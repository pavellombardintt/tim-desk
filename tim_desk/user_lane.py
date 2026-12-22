"""The user lane (8481): the way into the TIM network for the user's own clients (git, kubectl and Lens, the TIM Desk
browser profiles, Postman), with no guard and no confirmations; the agent stays off it by rule.

- CONNECT in TLS passthrough and plain `http://`, with no authentication. Each host leaves directly or through a
  corporate proxy as the corporate PAC says, its exits tried in order until one answers, DIRECT as the last; a 407
  of a corporate proxy becomes an explained 502, never a login dialog. Hosts of a level that is down (by the level's
  domains and networks in the shared configuration) get an immediate 503 with the reason; internet is unaffected.
- `GET /kube/token`: the gcloud token as an ExecCredential, for kubectl and Lens (kube-token.ps1).
- `GET /kube/clusters`: for desk-clients.ps1, each configured cluster's forward port, endpoint and CA.
- One TCP forward per cluster of the configuration at the Desk's start, from 8482, to the cluster's endpoint: TLS
  from kubectl and Lens goes through untouched, shell and port-forward included.

One Activity row per connection: client, host:port, outcome, bytes in and out, duration."""

import asyncio
import contextlib
import http
import json
import logging
import re
from dataclasses import dataclass

from tim_desk.configuration import kube_clusters
from tim_desk.connection import GOOGLE_APIS, UP
from tim_desk.levels import LevelFailed
from tim_desk.activity import USER_LANE
from tim_desk.messages import english, msg

FORWARDS_FROM = 8482
CONNECT_TIMEOUT = 15
HEAD_TIMEOUT = 30
ANSWER_TIMEOUT = 60
CHUNK = 65536
KUBE_PORT = 443
CORPORATE_407 = (
    "TIM Desk: corporate proxy {exit} asks for TIM credentials for {host}; the Desk does not send them, so this host "
    "cannot be reached from the user lane.\n"
)
_HTTP_URL = re.compile(r"http://(\[[^\]]+\]|[^/:?#]+)(?::(\d+))?([/?].*)?", re.IGNORECASE)
# The client of a connection, from its User-Agent: the first needle found names it.
_CLIENTS = (
    ("Edg/", "Edge"), ("OPR/", "Opera"), ("Firefox/", "Firefox"), ("Chrome/", "Chrome"), ("git/", "git"),
    ("kubectl/", "kubectl"), ("PostmanRuntime/", "Postman"), ("curl/", "curl"), ("tim-desk-kube-token", "kube-token"),
)  # fmt: skip
_DROPPED = {"proxy-authorization", "proxy-connection", "connection", "keep-alive"}

log = logging.getLogger("tim_desk.user_lane")


async def serve(handler, host=None, port=None, *, sock=None):
    """A TCP listener of the user lane (the lane itself or a forward), on host:port or on a socket already bound."""
    return await asyncio.start_server(handler, host, port, sock=sock, limit=CHUNK)


class Network:
    """The TCP connections the user lane opens: to a host directly, or to a corporate proxy."""

    async def open_connection(self, host, port):
        return await asyncio.wait_for(asyncio.open_connection(host, port, limit=CHUNK), CONNECT_TIMEOUT)


class _Refused(Exception):
    """The lane answers by itself instead of opening the way."""

    def __init__(self, status, body, outcome):
        super().__init__(english(outcome))
        self.status, self.body, self.outcome = status, body, outcome


@dataclass
class _Row:
    client: str = "?"
    target: str = ""
    outcome: dict | None = None
    sent: int = 0  # from the client to the host
    received: int = 0  # from the host to the client


class UserLane:
    def __init__(self, *, connection, configuration, pac, levels, network, activity, clock):
        self._connection = connection
        self._configuration = configuration
        self._pac = pac
        self._levels = levels
        self._network = network
        self._activity = activity
        self._clock = clock
        # The forwards are listeners: the clusters of the configuration at the Desk's start, as the wrapper publishes
        # their ports. A cluster's endpoint and CA come from gcloud the first time they are needed.
        self._clusters = {FORWARDS_FROM + i: c for i, c in enumerate(kube_clusters(configuration.read()))}
        self._found = {}  # port -> GkeCluster
        self.forwards = {port: self._forward(port) for port in self._clusters}

    async def handle(self, reader, writer):
        row, started = _Row(), self._clock.now()
        try:
            try:
                head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), HEAD_TIMEOUT)
            except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, TimeoutError, ConnectionError):
                return
            method, target, version, headers = _parse(head)
            row.client = _client(headers.get("user-agent", ""))
            try:
                if target.startswith("/"):
                    row.target = target.split("?")[0]
                    await self._own(method, row.target, writer, row)
                elif method == "CONNECT":
                    await self._tunnel(target, reader, writer, row)
                elif target.lower().startswith("http://"):
                    await self._http(method, target, version, head, headers, reader, writer, row)
                else:
                    raise _Refused(400, "TIM Desk: the user lane expects CONNECT or an http:// URL\n",
                                   msg("outcome_status", status=400))  # fmt: skip
            except _Refused as r:
                row.outcome = r.outcome
                await _reply(writer, r.status, r.body)
        except Exception as e:
            row.outcome = row.outcome or msg("outcome_error", detail=str(e) or type(e).__name__)
            log.warning("user lane connection broken: %r", e)
        finally:
            _close(writer)
            if row.target:
                self._record(row, started)

    # ---- the proxy ----

    async def _tunnel(self, target, reader, writer, row):
        host, _, port = target.rpartition(":")
        host = host.strip("[]").lower()
        if not host or not port.isdigit():
            raise _Refused(400, f"TIM Desk: CONNECT expects host:port, not {target}\n",
                           msg("outcome_status", status=400))  # fmt: skip
        row.target = f"{host}:{port}"
        self._level_up_for(host)

        async def tunnel(exit_, up_reader, up_writer):
            if exit_:
                await _connect_through(exit_, up_reader, up_writer, host, port)

        up_reader, up_writer, exit_, _ = await self._open(host, int(port), f"https://{host}/", tunnel)
        try:
            writer.write(b"HTTP/1.1 200 Connection established\r\n\r\n")
            await writer.drain()
            row.outcome = _opened(exit_)
            await _splice(reader, writer, up_reader, up_writer, row)
        finally:
            _close(up_writer)

    async def _http(self, method, target, version, head, headers, reader, writer, row):
        m = _HTTP_URL.fullmatch(target)
        if not m:
            raise _Refused(400, f"TIM Desk: invalid URL: {target}\n", msg("outcome_status", status=400))
        host, port, path = m[1].strip("[]").lower(), int(m[2] or 80), m[3] or "/"
        row.target = f"{host}:{port}"
        self._level_up_for(host)
        # Without a body the whole request is the head: an exit that closes without answering lets the next one try.
        # With a body, what has left cannot be sent again: once connected, that exit is the one.
        body = headers.get("transfer-encoding") or headers.get("content-length", "0").strip() not in ("", "0")

        async def send(exit_, up_reader, up_writer):
            # One request per connection: a corporate proxy wants the absolute form, a host the origin form.
            request = _rewrite(head, f"{method} {target if exit_ else path} {version}")
            up_writer.write(request)
            await up_writer.drain()
            answer = None if body else await asyncio.wait_for(up_reader.readuntil(b"\r\n\r\n"), ANSWER_TIMEOUT)
            return request, answer

        up_reader, up_writer, exit_, (request, answer) = await self._open(host, port, target, send)
        row.sent += len(request)
        upload = asyncio.create_task(_pipe(reader, up_writer, row, "sent")) if body else None
        try:
            if answer is None:
                try:
                    answer = await asyncio.wait_for(up_reader.readuntil(b"\r\n\r\n"), ANSWER_TIMEOUT)
                except (OSError, asyncio.IncompleteReadError) as e:
                    raise _Refused(502, f"TIM Desk: {_label(exit_)} gave no answer for {host}:{port} ({e})\n",
                                   msg("outcome_no_answer")) from None  # fmt: skip
            if exit_ and _status(answer) == 407:
                raise _corporate_407(exit_, host)
            writer.write(answer)
            row.received += len(answer)
            row.outcome = _opened(exit_)
            await _pipe(up_reader, writer, row, "received")
        finally:
            if upload:
                upload.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await upload
            _close(up_writer)

    async def _open(self, host, port, url, attempt):
        """A connection towards host:port through the first exit that answers (Connection.exits).
        `attempt(exit, reader, writer)` is what "answers" means beyond the TCP connection (a proxy's answer to CONNECT,
        a host's answer to a request); its result comes back with the connection."""
        errors = []
        for exit_ in self._connection.exits(url):
            try:
                up_reader, up_writer = await self._network.open_connection(*(exit_ or (host, port)))
            except OSError as e:
                errors.append(f"{_label(exit_)}: {e or type(e).__name__}")
                continue
            try:
                result = await attempt(exit_, up_reader, up_writer)
            except (OSError, asyncio.IncompleteReadError) as e:
                # Took the connection and closed it, or kept quiet: it did not answer.
                _close(up_writer)
                errors.append(f"{_label(exit_)}: {e or type(e).__name__}")
                continue
            except BaseException:
                _close(up_writer)
                raise
            return up_reader, up_writer, exit_, result
        unreachable = f"TIM Desk: {host}:{port} unreachable ({'; '.join(errors)})\n"
        raise _Refused(502, unreachable, msg("outcome_unreachable"))

    def _level_up_for(self, host):
        """Refuses at once a host of a level that is down."""
        if level := self._connection.down_level_for(host):
            label = english(msg(f"level.{level}"))
            raise _Refused(503, f"TIM Desk: {label} down\n", msg("outcome_level_down", level=msg(f"level.{level}")))

    def _level_up_for_google(self):
        if not self._connection.is_up("level1"):
            label = english(msg("level.level1"))
            raise _Refused(503, f"TIM Desk: {label} down\n", msg("outcome_level_down", level=msg("level.level1")))

    # ---- the lane's own answers ----

    async def _own(self, method, path, writer, row):
        if method == "GET" and path == "/kube/token":
            token = await self._gcloud(self._levels.gcloud_token)
            body = {
                "apiVersion": "client.authentication.k8s.io/v1",
                "kind": "ExecCredential",
                "status": {"token": token.token, "expirationTimestamp": token.expiry},
            }
            row.outcome = msg("outcome_gcloud_token")
        elif method == "GET" and path == "/kube/clusters":
            clusters = []
            for port, c in self._clusters.items():
                found = await self._cluster(port)
                clusters.append({"name": c.name, "port": port, "endpoint": found.endpoint, "ca": found.ca})
            body = {"clusters": clusters}
            row.outcome = (
                msg("outcome_kube_clusters_one")
                if len(clusters) == 1
                else msg("outcome_kube_clusters_many", count=len(clusters))
            )
        else:
            raise _Refused(404, "TIM Desk: the user lane is a proxy, not a web site\n",
                           msg("outcome_status", status=404))  # fmt: skip
        await _reply(writer, 200, json.dumps(body), "application/json")

    async def _gcloud(self, ask, **settings):
        gcloud = self._connection.snapshot()["levels"]["gcloud"]
        if gcloud["state"] != UP:
            raise _Refused(503, "TIM Desk: gcloud not logged in: complete the gcloud login from Connection\n",
                           msg("outcome_gcloud_down"))  # fmt: skip
        # Google's APIs are reached through the 1st level only: without it the login is not expired, just unreachable.
        self._level_up_for_google()
        try:
            return await ask(https_proxy=self._pac.https_proxy(GOOGLE_APIS), **settings)
        except LevelFailed as e:
            self._connection.expire_gcloud(e.message, gcloud["since"])
            raise _Refused(503, f"TIM Desk: gcloud did not answer: {e}\n",
                           msg("outcome_gcloud_error", detail=e.message)) from None  # fmt: skip

    async def _cluster(self, port):
        if port not in self._found:
            c = self._clusters[port]
            self._found[port] = await self._gcloud(
                self._levels.gke_cluster, project=c.project, location=c.location, name=c.cluster
            )
        return self._found[port]

    # ---- the forwards ----

    def _forward(self, port):
        async def handle(reader, writer):
            row, started = _Row(client=f"kube {self._clusters[port].name}", target=f":{port}"), self._clock.now()
            up_writer = None
            try:
                found = await self._cluster(port)
                row.target = f"{found.endpoint}:{KUBE_PORT}"
                self._level_up_for(found.endpoint)
                try:
                    up_reader, up_writer = await self._network.open_connection(found.endpoint, KUBE_PORT)
                except OSError as e:
                    raise _Refused(None, None, msg("outcome_unreachable_detail", detail=str(e) or type(e).__name__)) from None
                row.outcome = msg("outcome_opened_forward")
                await _splice(reader, writer, up_reader, up_writer, row)
            except _Refused as r:
                # Plain TCP: no answer to give, only the connection to close.
                row.outcome = r.outcome
            except Exception as e:
                row.outcome = row.outcome or msg("outcome_error", detail=str(e) or type(e).__name__)
                log.warning("user lane forward %d broken: %r", port, e)
            finally:
                if up_writer:
                    _close(up_writer)
                _close(writer)
                self._record(row, started)

        return handle

    def _record(self, row, started):
        duration = self._clock.now() - started
        outcome = row.outcome or msg("outcome_error", detail="")
        message = msg(
            "user_lane_connection",
            client=row.client,
            target=row.target,
            outcome=outcome,
            bytes_out=msg("fmt_bytes", bytes=row.sent),
            bytes_in=msg("fmt_bytes", bytes=row.received),
            duration=msg("fmt_duration", seconds=duration),
        )
        self._activity.add(
            USER_LANE, message, client=row.client, target=row.target, outcome=outcome, bytes_out=row.sent,
            bytes_in=row.received, duration=duration,
        )  # fmt: skip
        log.info("user lane connection", extra={"pino": {
            "listener": "user lane", "client": row.client, "target": row.target, "outcome": english(outcome),
            "bytesOut": row.sent, "bytesIn": row.received, "duration": duration,
        }})  # fmt: skip


def _corporate_407(exit_, host):
    """A 407 of a corporate proxy: the Desk sends no TIM credentials, and the client gets no login dialog."""
    body = CORPORATE_407.format(exit=_label(exit_), host=host)
    return _Refused(502, body, msg("outcome_proxy_auth"))


async def _connect_through(exit_, reader, writer, host, port):
    """Opens the tunnel to host:port on a corporate proxy."""
    writer.write(f"CONNECT {host}:{port} HTTP/1.1\r\nHost: {host}:{port}\r\n\r\n".encode())
    await writer.drain()
    answer = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), HEAD_TIMEOUT)
    status = _status(answer)
    if status == 407:
        raise _corporate_407(exit_, host)
    if status != 200:
        line = answer.split(b"\r\n")[0].decode("latin-1")
        raise _Refused(502, f"TIM Desk: corporate proxy {_label(exit_)} answered {line}\n",
                       msg("outcome_proxy_status", status=status))  # fmt: skip


async def _pipe(reader, writer, row, counter):
    try:
        while data := await reader.read(CHUNK):
            setattr(row, counter, getattr(row, counter) + len(data))
            writer.write(data)
            await writer.drain()
        if writer.can_write_eof():
            writer.write_eof()
    except OSError:
        pass


async def _splice(client_reader, client_writer, up_reader, up_writer, row):
    await asyncio.gather(_pipe(client_reader, up_writer, row, "sent"), _pipe(up_reader, client_writer, row, "received"))


async def _reply(writer, status, body, content_type="text/plain; charset=utf-8"):
    data = body.encode()
    writer.write(
        f"HTTP/1.1 {status} {http.HTTPStatus(status).phrase}\r\nContent-Type: {content_type}\r\n"
        f"Content-Length: {len(data)}\r\nConnection: close\r\n\r\n".encode() + data
    )
    with contextlib.suppress(OSError):
        await writer.drain()


def _close(writer):
    with contextlib.suppress(OSError, RuntimeError):
        writer.close()


def _parse(head):
    lines = head.decode("latin-1").split("\r\n")
    method, target, version = lines[0].split(" ", 2)
    headers = {}
    for line in lines[1:]:
        name, colon, value = line.partition(":")
        if colon:
            headers[name.strip().lower()] = value.strip()
    return method.upper(), target, version, headers


def _rewrite(head, first_line):
    """The request as it leaves: without the hop-by-hop and proxy headers, asking the server to close afterwards."""
    keep = [first_line]
    for line in head.decode("latin-1").split("\r\n")[1:]:
        if line and line.partition(":")[0].strip().lower() not in _DROPPED:
            keep.append(line)
    keep.append("Connection: close")
    return ("\r\n".join(keep) + "\r\n\r\n").encode("latin-1")


def _status(answer):
    parts = answer.split(b" ", 2)
    return int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else None


def _client(user_agent):
    for needle, name in _CLIENTS:
        if needle in user_agent:
            return name
    return user_agent.split("/")[0].strip()[:40] or "?"


def _label(exit_):
    return "direct" if exit_ is None else f"{exit_[0]}:{exit_[1]}"


def _opened(exit_):
    return msg("outcome_opened_direct") if exit_ is None else msg("outcome_opened_proxy", proxy=_label(exit_))
