"""The one seam of the Desk: its three listeners driven in-process, with fakes at the edge of the world. The user lane
and its forwards are TCP listeners (CONNECT is a tunnel, not an HTTP request): they run on loopback ports."""

import asyncio
import base64
import contextlib
import fnmatch
import json
import logging
import re
import socket
from collections import deque
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

import httpx
import pytest

from tim_desk.desk import AGENT_LANE_PORT, PAGE_PORT, create_desk
from tim_desk.levels import GcloudToken, GkeCluster, Level1Up, Level2Up
from tim_desk.levels_log import LOGGER as LEVELS_LOGGER
from tim_desk.page_key import read_page_key
from tim_desk.user_lane import serve

PAGE_ORIGIN = f"http://127.0.0.1:{PAGE_PORT}"


class FakeLevels:
    """Stands in for the levels supervisor: no strongSwan, no openconnect, no gcloud. Both levels start down; each
    login and each free check goes well unless a test queues another outcome (an exception of `tim_desk.levels`, or a
    result)."""

    def __init__(self):
        self.calls = []
        self.level1 = deque()
        self.level2 = deque()
        self.gcloud = deque()
        self.level1_checks = deque()
        self.level2_checks = deque()
        self.tokens = deque()
        self.clusters = deque()
        self.server_pin = "pin-sha256:abc="  # what the 2nd level server's certificate gives
        self.gcloud_url = "https://accounts.google.com/o/oauth2/auth?client_id=prova"

    def names(self):
        return [name for name, _ in self.calls]

    @staticmethod
    def _outcome(queue, default):
        outcome = queue.popleft() if queue else default
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    async def level1_check(self, **settings):
        self.calls.append(("level1_check", settings))
        return self._outcome(self.level1_checks, None)

    async def level2_check(self, **settings):
        self.calls.append(("level2_check", settings))
        return self._outcome(self.level2_checks, self.server_pin)

    async def level1_up(self, **settings):
        self.calls.append(("level1_up", settings))
        return self._outcome(self.level1, Level1Up(address="10.200.0.7"))

    async def level1_down(self):
        self.calls.append(("level1_down", {}))

    async def level2_up(self, **settings):
        self.calls.append(("level2_up", settings))
        return self._outcome(self.level2, Level2Up())

    async def level2_down(self):
        self.calls.append(("level2_down", {}))

    async def gcloud_login_start(self, **settings):
        self.calls.append(("gcloud_login_start", settings))
        return self.gcloud_url

    async def gcloud_login_finish(self, code):
        self.calls.append(("gcloud_login_finish", {"code": code}))
        return self._outcome(self.gcloud, "utente@example.test")

    async def gcloud_login_cancel(self):
        self.calls.append(("gcloud_login_cancel", {}))

    async def gcloud_logout(self, **settings):
        """True when Google revoked the login, as the real one with the 1st level up."""
        self.calls.append(("gcloud_logout", settings))
        return settings["revoke"]

    async def gcloud_token(self, **settings):
        self.calls.append(("gcloud_token", settings))
        return self._outcome(self.tokens, GcloudToken(token="ya29.token-di-prova", expiry="2027-01-15T10:00:00Z"))

    async def gke_cluster(self, **settings):
        self.calls.append(("gke_cluster", settings))
        return self._outcome(self.clusters, GkeCluster(endpoint="10.32.0.5", ca="Q0EtZGktcHJvdmE="))


class FakeUpstreams(httpx.AsyncBaseTransport):
    """The TIM hosts the Desk calls out to. A host answers only once a test gives it a handler. `via(proxy)` is the
    way through a corporate proxy: the same hosts, noted in `through` as (proxy, host), unless the proxy is in
    `dead`."""

    def __init__(self):
        self.hosts = {}
        self.through = []
        self.dead = set()

    def add(self, host, handler):
        self.hosts[host] = handler

    async def handle_async_request(self, request):
        handler = self.hosts.get(request.url.host)
        if handler is None:
            raise httpx.ConnectError(f"no fake upstream for {request.url.host}", request=request)
        return handler(request)

    def via(self, proxy):
        upstreams = self

        class ThroughProxy(httpx.AsyncBaseTransport):
            async def handle_async_request(self, request):
                if proxy in upstreams.dead:
                    raise httpx.ConnectError(f"no fake proxy {proxy}", request=request)
                upstreams.through.append((proxy, request.url.host))
                return await upstreams.handle_async_request(request)

        return ThroughProxy()


class FakeNetwork:
    """The TCP connections the user lane opens, to a host or to a corporate proxy. A host:port answers only once a
    test gives it a handler, an asyncio stream handler that plays the server on a loopback port."""

    def __init__(self):
        self.handlers = {}
        self.servers = {}
        self.opened = []

    def add(self, host, port, handler):
        self.handlers[(host, port)] = handler

    async def open_connection(self, host, port):
        self.opened.append(f"{host}:{port}")
        handler = self.handlers.get((host, port))
        if handler is None:
            raise ConnectionRefusedError(f"no fake host {host}:{port}")
        if (host, port) not in self.servers:
            self.servers[(host, port)] = await asyncio.start_server(handler, "127.0.0.1", 0)
        return await asyncio.open_connection("127.0.0.1", _port(self.servers[(host, port)]))

    async def close(self):
        for server in self.servers.values():
            server.close()


def _port(server):
    return server.sockets[0].getsockname()[1]


class FakeKibana:
    """A Kibana as Discover asks it, over plain http on the fake network: `POST /internal/search/es` with
    `{"params": {"index", "body"}}`, behind its Desk secret. It holds documents (index, source) and answers the
    queries Elasticsearch would: bool filters of match_phrase (the words of the phrase, in order, among the field's), ids, a range on
    @timestamp in epoch_millis, should with minimum_should_match; sort on @timestamp, size, _source includes. A
    Kibana 7 (evo) gives hits.total as a number, a Kibana 8 (green) as {value, relation}."""

    def __init__(self, version, authorization):
        self.version = version
        self.authorization = authorization
        self.docs = []  # (index, id, source)
        self.searches = []  # the params of each search

    def add(self, index, source):
        self.docs.append((index, f"doc{len(self.docs) + 1}", source))

    async def handle(self, reader, writer):
        head = await reader.readuntil(b"\r\n\r\n")
        lines = head.decode("latin-1").split("\r\n")
        headers = {k.strip().lower(): v.strip() for k, _, v in (line.partition(":") for line in lines[1:] if line)}
        body = await reader.readexactly(int(headers.get("content-length", 0)))
        method, path = lines[0].split(" ")[:2]
        if headers.get("authorization") != self.authorization:
            status, answer = 401, {"statusCode": 401, "error": "Unauthorized", "message": "[security_exception]"}
        elif method != "POST" or path != "/internal/search/es":
            status, answer = 404, {"statusCode": 404, "error": "Not Found", "message": "Not Found"}
        elif headers.get("x-elastic-internal-origin") != "kibana":
            status, answer = 400, {"statusCode": 400, "error": "Bad Request", "message": "not an internal request"}
        else:
            params = json.loads(body)["params"]
            self.searches.append(params)
            status, answer = 200, self._search(params)
        data = json.dumps(answer).encode()
        writer.write(b"HTTP/1.1 %d X\r\nContent-Type: application/json\r\nContent-Length: %d\r\n\r\n" % (status, len(data))
                     + data)  # fmt: skip
        await writer.drain()
        writer.close()

    def _search(self, params):
        patterns = params["index"].split(",")
        # A data stream (green) holds its documents in backing indices: .ds-<name>-<date>-<generation>.
        patterns += [f".ds-{p}-*" for p in patterns]
        query = params["body"].get("query", {"match_all": {}})
        found = [d for d in self.docs if any(fnmatch.fnmatch(d[0], p) for p in patterns) and _matches(d, query)]
        order = next(iter((params["body"].get("sort") or [{"@timestamp": "asc"}])[0].values()))
        order = order["order"] if isinstance(order, dict) else order
        found.sort(key=lambda d: _ms(d[2]["@timestamp"]), reverse=order == "desc")
        total = len(found)
        hits = [
            {"_index": i, "_id": id_, "_score": None, "_source": _only(source, params["body"].get("_source")),
             "sort": [_ms(source["@timestamp"])]}
            for i, id_, source in found[: params["body"].get("size", 10)]
        ]  # fmt: skip
        return {
            "rawResponse": {
                "took": 3, "timed_out": False,
                "hits": {"total": total if self.version == 7 else {"value": total, "relation": "eq"},
                         "max_score": None, "hits": hits},
            },
            "isPartial": False, "isRunning": False, "total": 1, "loaded": 1,
        }  # fmt: skip


def _field(source, dotted):
    for key in dotted.split("."):
        if not isinstance(source, dict) or key not in source:
            return None
        source = source[key]
    return source


def _ms(timestamp):
    return int(datetime.fromisoformat(timestamp.replace("Z", "+00:00")).timestamp() * 1000)


def _words(text):
    """The words of a text field as Elasticsearch's standard analyzer cuts them, near enough: lower case, split on
    anything but letters, digits, "_" and a "." between them (a host name stays one word)."""
    return re.findall(r"[a-z0-9_]+(?:\.[a-z0-9_]+)*", str(text).lower())


def _matches(doc, query):
    (kind, arg), = query.items()
    if kind == "match_all":
        return True
    if kind == "ids":
        return doc[1] in arg["values"]
    if kind == "match_phrase":
        (field, value), = arg.items()
        found = _field(doc[2], field)
        if found is None:
            return False
        words, phrase = _words(found), _words(value)
        return any(words[i : i + len(phrase)] == phrase for i in range(len(words) - len(phrase) + 1))
    if kind == "range":
        (field, bounds), = arg.items()
        at = _ms(_field(doc[2], field))
        return bounds.get("gte", at) <= at <= bounds.get("lte", at)
    if kind == "bool":
        should = arg.get("should", [])
        return (all(_matches(doc, q) for q in arg.get("filter", []) + arg.get("must", []))
                and sum(_matches(doc, q) for q in should) >= arg.get("minimum_should_match", 1 if should else 0))  # fmt: skip
    raise AssertionError(f"the fake Kibana does not know {kind}")


def _only(source, wanted):
    """The _source as Elasticsearch filters it: only the fields given (a list, or {"includes": [...]})."""
    if wanted is None:
        return source
    includes = wanted if isinstance(wanted, list) else wanted.get("includes")
    if not includes:
        return source
    out = {}
    for dotted in includes:
        value = _field(source, dotted)
        if value is None:
            continue
        holder = out
        *parents, last = dotted.split(".")
        for key in parents:
            holder = holder.setdefault(key, {})
        holder[last] = value
    return out


@dataclass
class Pm:
    """What a collection's script sees, as `pm` in Postman: the Postman environment, the local variables (as
    pm.variables.set leaves them) and the console, a list of (level, text)."""

    environment: dict
    variables: dict
    console: list
    response: httpx.Response | None = None


class FakeRuntime:
    """Stands in for node with postman-runtime: no JavaScript. Like it, it takes the call's collection (only the call
    and its folders), the Postman environment and the proxy the Desk gives it, resolves the {{variables}} (local over
    the environment's over the collection's) and sends the request through that proxy. A test plays the collection's
    scripts with `prerequest(pm)` and `test(pm)`."""

    def __init__(self):
        self.jobs = []
        self.prerequest = None
        self.test = None
        self.error = None  # what the runtime says instead of an answer, when a test sets it

    async def run(self, *, collection, environment, proxy, timeout):
        self.jobs.append({"collection": collection, "environment": environment, "proxy": proxy, "timeout": timeout})
        out = {"request": None, "response": None, "console": [], "environment": {}, "error": None}
        pm = Pm({v["key"]: v["value"] for v in environment["values"]}, {}, [])
        if self.prerequest:
            self.prerequest(pm)
        item = collection["item"][0]
        while "item" in item:
            item = item["item"][0]
        call = item["request"]

        def resolve(text):
            scopes = {v["key"]: v["value"] for v in collection.get("variable", [])} | pm.environment | pm.variables
            return re.sub(r"\{\{([^{}]+)\}\}", lambda m: str(scopes.get(m[1], m[0])), text)

        url = call["url"]["raw"]
        for v in call["url"].get("variable", []):
            url = re.sub(rf"/:{re.escape(v['key'])}(?=[/?#]|$)", lambda m, v=v: "/" + resolve(v["value"]), url)
        method, url = call["method"], resolve(url)
        headers = [(h["key"], resolve(h["value"])) for h in call.get("header", []) if not h.get("disabled")]
        auth = call.get("auth") or {}
        if auth.get("type") == "bearer":
            token = resolve(next(p["value"] for p in auth["bearer"] if p["key"] == "token"))
            if token:  # as postman-runtime: no header without a token
                headers.append(("Authorization", f"Bearer {token}"))
        body = call.get("body") or {}
        content = None
        if body.get("mode") == "raw":
            content = resolve(body["raw"])
        elif body.get("mode") == "urlencoded":
            pairs = [p for p in body["urlencoded"] if not p.get("disabled")]
            content = "&".join(f"{quote(p['key'])}={quote(resolve(p['value']))}" for p in pairs)
            headers.append(("Content-Type", "application/x-www-form-urlencoded"))
        headers.append(("User-Agent", "PostmanRuntime/7.57.0"))
        out["request"] = {"method": method, "url": url, "headers": [list(h) for h in headers], "body": content}
        if self.error:
            out["error"] = self.error
        else:
            async with httpx.AsyncClient(proxy=proxy, trust_env=False) as client:
                try:
                    pm.response = await client.request(method, url, headers=headers, content=content)
                except httpx.HTTPError as e:
                    out["error"] = f"richiesta: {e}"
            if pm.response is not None:
                r = pm.response
                out["response"] = {
                    "status": r.status_code, "reason": r.reason_phrase,
                    "headers": [[k, v] for k, v in r.headers.multi_items()],
                    "body": base64.b64encode(r.content).decode(), "time": 120,
                }  # fmt: skip
                if self.test:
                    self.test(pm)
        out["console"] = [{"level": level, "text": text} for level, text in pm.console]
        out["environment"] = pm.environment
        return out


class FakeClock:
    """Time that moves only when a test says so."""

    def __init__(self, start=1_800_000_000.0):
        self.t = start
        self._sleepers = []  # (until, future)

    def now(self):
        return self.t

    def advance(self, seconds):
        self.t += seconds
        for until, woken in self._sleepers:
            if until <= self.t and not woken.done():
                woken.set_result(None)

    async def sleep_until(self, when):
        if when <= self.t:
            return
        woken = asyncio.get_running_loop().create_future()
        sleeper = (when, woken)
        self._sleepers.append(sleeper)
        try:
            await woken
        finally:
            self._sleepers.remove(sleeper)


@dataclass
class Harness:
    levels: FakeLevels
    upstreams: FakeUpstreams
    network: FakeNetwork
    clock: FakeClock
    page: httpx.AsyncClient
    agent_lane: httpx.AsyncClient
    user_lane: httpx.AsyncClient  # the user lane's own endpoints (/kube/…), asked directly
    user_lane_port: int
    forward_ports: dict  # the forward's port in the Desk (8482, …) -> its loopback port here
    secrets_dir: Path
    new_browser: Callable[[], httpx.AsyncClient]
    page_app: object
    agent_lane_app: object  # for a client that hangs up, which httpx cannot play
    stop: Callable[[], Awaitable[None]]  # what __main__ does on SIGTERM, once the listeners are closed
    closing: Callable[[], None]  # what __main__ does on SIGTERM first: the long requests end, the listeners can close
    watch_gcloud: Callable[..., Awaitable[None]]  # the gcloud check __main__ runs every few minutes
    runtime: "FakeRuntime"
    config_dir: Path
    def kibana(self, host, port, version, authorization):
        """A Discover-shaped Kibana at host:port of the fake network, behind the `authorization` it takes."""
        kibana = FakeKibana(version, authorization)
        self.network.add(host, port, kibana.handle)
        return kibana

    def through_user_lane(self, **kwargs):
        """A client that has the user lane as its proxy, as git or Postman on the host."""
        return httpx.AsyncClient(proxy=f"http://127.0.0.1:{self.user_lane_port}", trust_env=False, **kwargs)

    async def tunnel(self, target, user_agent="git/2.47.1"):
        """CONNECT target on the user lane: the status line, the body of a refusal, and the open stream."""
        reader, writer = await asyncio.open_connection("127.0.0.1", self.user_lane_port)
        writer.write(f"CONNECT {target} HTTP/1.1\r\nHost: {target}\r\nUser-Agent: {user_agent}\r\n\r\n".encode())
        await writer.drain()
        head = (await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 5)).decode()
        status = head.split("\r\n")[0]
        body = ""
        if " 200 " not in status:
            body = (await asyncio.wait_for(reader.read(), 5)).decode()
            writer.close()
        return status, body, reader, writer

    def page_key(self):
        # What the wrapper and the "Apri TIM Desk" shortcut get with `podman exec`.
        return read_page_key(self.secrets_dir)

    async def one_time_link(self):
        r = await self.page.get("/login/link", headers={"Authorization": f"Bearer {self.page_key()}"})
        assert r.status_code == 200
        return r.json()["url"]

    @staticmethod
    async def open_link(browser, url):
        assert url.startswith(PAGE_ORIGIN + "/login?code=")
        return await browser.get(url.removeprefix(PAGE_ORIGIN))

    @contextlib.asynccontextmanager
    async def unlocked_browser(self):
        async with self.new_browser() as browser:
            await self.open_link(browser, await self.one_time_link())
            yield browser

    @contextlib.asynccontextmanager
    async def event_stream(self, browser):
        cookie = "; ".join(f"{k}={v}" for k, v in browser.cookies.items())
        stream = EventStream(self.page_app, "/api/stream", {"cookie": cookie})
        try:
            yield stream
        finally:
            await stream.close()

    @contextlib.asynccontextmanager
    async def notifier_stream(self, key=None):
        """What the notifier on the host listens to, with the page key it read with `podman exec`."""
        stream = EventStream(self.page_app, "/host/events", {"authorization": f"Bearer {key or self.page_key()}"})
        try:
            yield stream
        finally:
            await stream.close()


def _client(app, port):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=f"http://127.0.0.1:{port}")


class EventStream:
    """An EventSource on the page listener (a browser's, or the notifier's): httpx's ASGI transport waits for the
    whole body, a stream never ends."""

    def __init__(self, app, path, headers):
        self.status = None
        self._events = asyncio.Queue()
        self._buffer = ""
        self._gone = asyncio.Event()
        scope = {
            "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "GET", "scheme": "http",
            "path": path, "raw_path": path.encode(), "query_string": b"", "root_path": "",
            "headers": [(b"host", f"127.0.0.1:{PAGE_PORT}".encode())]
                       + [(k.encode(), v.encode()) for k, v in headers.items()],
            "client": ("127.0.0.1", 50000), "server": ("127.0.0.1", PAGE_PORT),
        }  # fmt: skip
        self._task = asyncio.create_task(app(scope, self._receive, self._send))

    async def _receive(self):
        await self._gone.wait()
        return {"type": "http.disconnect"}

    async def _send(self, message):
        if message["type"] == "http.response.start":
            self.status = message["status"]
            return
        self._buffer += message.get("body", b"").decode()
        while "\n\n" in self._buffer:
            block, self._buffer = self._buffer.split("\n\n", 1)
            fields = dict(line.split(": ", 1) for line in block.splitlines() if line and not line.startswith(":"))
            if fields:
                self._events.put_nowait((fields.get("event", "message"), json.loads(fields["data"])))
        if not message.get("more_body", False):
            self._events.put_nowait(None)

    async def next(self, timeout=2):
        """The next (event, data), or None once the Desk has closed the stream."""
        return await asyncio.wait_for(self._events.get(), timeout)

    async def close(self):
        self._gone.set()
        await asyncio.wait_for(self._task, 2)


@pytest.fixture
def desk_config():
    """The config.json the Desk finds at its start: none, unless a test module says otherwise."""
    return None


@pytest.fixture
async def desk(tmp_path, desk_config):
    levels, upstreams, network, clock = FakeLevels(), FakeUpstreams(), FakeNetwork(), FakeClock()
    runtime = FakeRuntime()
    if desk_config is not None:
        (tmp_path / "config").mkdir()
        (tmp_path / "config" / "config.json").write_text(json.dumps(desk_config), encoding="utf-8")
    # The user lane's port is known before the Desk is built: the calls go out through it.
    lane_socket = socket.socket()
    lane_socket.bind(("127.0.0.1", 0))
    lane_port = lane_socket.getsockname()[1]
    d = create_desk(
        levels=levels, upstreams=upstreams, proxied=upstreams.via, network=network, clock=clock, secrets_dir=tmp_path,
        config_dir=tmp_path / "config", runtime=runtime, user_lane_proxy=f"http://127.0.0.1:{lane_port}",
        host_folder=Path,
    )  # fmt: skip
    # As __main__: the levels supervisor's lines reach the levels' log.
    levels_logger = logging.getLogger(LEVELS_LOGGER)
    levels_logger.addHandler(d.levels_log)
    levels_logger.setLevel(logging.INFO)
    async with contextlib.AsyncExitStack() as stack:
        stack.callback(levels_logger.setLevel, logging.NOTSET)
        stack.callback(levels_logger.removeHandler, d.levels_log)
        page = await stack.enter_async_context(_client(d.page, PAGE_PORT))
        agent = await stack.enter_async_context(_client(d.agent_lane, AGENT_LANE_PORT))
        lane = await serve(d.user_lane.handle, sock=lane_socket)
        forwards = {port: await serve(handler, "127.0.0.1", 0) for port, handler in d.user_lane.forwards.items()}
        for server in (lane, *forwards.values()):
            stack.callback(server.close)
        stack.push_async_callback(network.close)
        user = await stack.enter_async_context(
            httpx.AsyncClient(base_url=f"http://127.0.0.1:{_port(lane)}", trust_env=False)
        )

        def new_browser():
            return _client(d.page, PAGE_PORT)

        yield Harness(
            levels, upstreams, network, clock, page, agent, user, _port(lane),
            {port: _port(server) for port, server in forwards.items()}, tmp_path, new_browser, d.page, d.agent_lane,
            d.stop, d.closing, d.watch_gcloud, runtime, tmp_path / "config",
        )  # fmt: skip
