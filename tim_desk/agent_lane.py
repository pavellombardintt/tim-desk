"""The agent lane (8480): the only way into the TIM network for the coding agent.

- `/https://host/path?query`: the request, as the agent sent it, to that host, once the guard allows it and the level
  the host needs is up. It leaves as the user lane's requests do: through the exits of the corporate PAC in order,
  DIRECT as the last; no redirects followed.
- `GET /status`: the container, the 1st and 2nd level, the gcloud login (asked to gcloud, so that an expired one
  shows) and the hosts of the environments.

Every answer carries `X-Desk-Verdict`; the Desk's refusals are 403 with `{verdict, reason}`. Every request is a
Registro row (method, URL, verdict, status, duration), never bodies. Only the agent's scripts and tools use it: a
request from a web page (an `Origin`, or a host name other than loopback's) is refused."""

import json
from dataclasses import dataclass, field

import httpx
from starlette.requests import Request

from tim_desk.configuration import ENVIRONMENTS
from tim_desk.connection import GOOGLE_APIS, LEVEL_LABELS, LEVELS, UP
from tim_desk.guard import ALLOW, CONFIRM, DENY, decide
from tim_desk.levels import LevelFailed
from tim_desk.registro import AGENT_LANE

OFFLINE = "offline"
EXPIRED = "expired"
VERDICT = "x-desk-verdict"
# The Desk reached no exit for the host: the request did not leave, or left with no answer.
UNREACHABLE = "x-desk-unreachable"
TIMEOUT = httpx.Timeout(90, connect=15)
# The names the agent's clients reach the lane by. Any other is a web page that got 127.0.0.1 for its own name.
_LOOPBACK_NAMES = {"127.0.0.1", "localhost", "[::1]"}
# Not passed on: hop by hop, set again for the way out, or telling where the request came from.
_DROPPED = {
    "host", "content-length", "connection", "keep-alive", "proxy-authorization", "proxy-connection", "te", "trailer",
    "transfer-encoding", "upgrade", "accept-encoding", "origin",
}  # fmt: skip
# The body comes back as httpx gives it, decoded and whole.
_DROPPED_BACK = {"connection", "keep-alive", "transfer-encoding", "content-length", "content-encoding", "trailer"}
NEEDS_CONFIRMATION = "{reason}: serve una conferma dell'utente, e la corsia agente non le chiede ancora"


@dataclass
class _Answer:
    status: int
    verdict: str
    body: bytes
    headers: list = field(default_factory=list)
    reason: str | None = None  # of a refusal or a host not reached, for the Registro
    rule: str | None = None  # of the guard


class AgentLane:
    def __init__(self, *, connection, configuration, levels, pac, upstreams, proxied, registro, clock, own_hosts):
        self._connection = connection
        self._configuration = configuration
        self._levels = levels
        self._pac = pac
        self._upstreams = upstreams
        self._proxied = proxied  # proxy URL -> transport through that corporate proxy
        self._via = {}
        self._registro = registro
        self._clock = clock
        self._own = own_hosts

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return
        request = Request(scope, receive)
        started = self._clock.now()
        target = _target(scope)
        # Read whole before any answer, refusals too: a connection closed with the body unread ends in a reset that
        # can reach the client before the answer.
        sent = await request.body()
        name = _host_name(request.headers.get("host", ""))
        if request.headers.get("origin") is not None:
            answer = _refusal(DENY, "una pagina web non usa la corsia agente")
        elif name not in _LOOPBACK_NAMES:
            answer = _refusal(DENY, f"la corsia agente si chiama solo come 127.0.0.1, non come {name}")
        elif scope["method"] == "GET" and target == "/status":
            answer = _Answer(200, ALLOW, *_json(await self._status()))
        elif target.lower().startswith(("/https://", "/http://")):
            target = target[1:]
            answer = await self._forward(request.method, request.headers, sent, target)
        else:
            answer = _refusal(DENY, "la corsia agente conosce /https://… e /status", status=404)
        await send({
            "type": "http.response.start", "status": answer.status,
            "headers": [*answer.headers, (b"content-length", str(len(answer.body)).encode()),
                        (VERDICT.encode(), answer.verdict.encode())],
        })  # fmt: skip
        await send({"type": "http.response.body", "body": answer.body})
        self._record(scope["method"], target, answer, started)

    async def _forward(self, method, received_headers, body, url):
        decision = decide(method, url, self._configuration.read()["shared"], self._own)
        if decision.decision == DENY:
            return _refusal(DENY, decision.reason, rule=decision.rule)
        if decision.decision == CONFIRM:
            return _refusal(DENY, NEEDS_CONFIRMATION.format(reason=decision.reason), rule=decision.rule)
        host = httpx.URL(url).host
        if level := self._connection.down_level_for(host):
            reason = f"{LEVEL_LABELS[level]} giù: chiedi all'utente di ricollegarsi"
            return _refusal(OFFLINE, reason, rule=decision.rule)
        headers = [(k, v) for k, v in received_headers.raw if k.decode("latin-1").lower() not in _DROPPED]
        errors = []
        for exit_ in self._connection.exits(url):
            out = httpx.Request(method, url, headers=headers, content=body, extensions={"timeout": TIMEOUT.as_dict()})
            try:
                response = await self._transport(exit_).handle_async_request(out)
                try:
                    content = await response.aread()
                finally:
                    await response.aclose()
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.ProxyError) as e:
                # Not connected: nothing left, the next exit can try.
                errors.append(f"{_label(exit_)}: {e or type(e).__name__}")
                continue
            except httpx.HTTPError as e:
                errors.append(f"{_label(exit_)}: {e or type(e).__name__}")
                break
            back = [(k, v) for k, v in response.headers.raw if k.decode("latin-1").lower() not in _DROPPED_BACK]
            return _Answer(response.status_code, ALLOW, content, back, rule=decision.rule)
        reason = f"{host} non raggiungibile ({'; '.join(errors)})"
        headers = [(b"content-type", b"text/plain; charset=utf-8"), (UNREACHABLE.encode(), b"1")]
        return _Answer(502, ALLOW, f"TIM Desk: {reason}\n".encode(), headers, reason, decision.rule)

    def _transport(self, exit_):
        if exit_ is None:
            return self._upstreams
        proxy = f"http://{exit_[0]}:{exit_[1]}"
        if proxy not in self._via:
            self._via[proxy] = self._proxied(proxy)
        return self._via[proxy]

    async def _status(self):
        levels = self._connection.snapshot()["levels"]
        environments = self._configuration.read()["shared"]["environments"]
        gcloud = levels["gcloud"]
        if gcloud["state"] == UP:
            # Up since the login, but Google may want it again: only gcloud knows.
            try:
                await self._levels.gcloud_token(https_proxy=self._pac.https_proxy(GOOGLE_APIS))
            except LevelFailed as e:
                gcloud = {**gcloud, "state": EXPIRED, "error": str(e)}
        return {
            "container": {"state": "up"},
            **{k: levels[k] for k in LEVELS},
            "gcloud": gcloud,
            "environments": {e: environments[e] for e in ENVIRONMENTS},
        }

    def _record(self, method, url, answer, started):
        duration = self._clock.now() - started
        text = f"{method} {url} · {answer.verdict} · {answer.status} · {_seconds(duration)}"
        if answer.reason:
            text += f" · {answer.reason}"
        self._registro.add(
            AGENT_LANE, text, method=method, url=url, verdict=answer.verdict, status=answer.status,
            reason=answer.reason, rule=answer.rule, duration=duration,
        )  # fmt: skip


def _target(scope):
    """The path as sent, query included: `/https://host/a%2Fb?x=1` stays as it is."""
    path = scope.get("raw_path") or scope["path"].encode()
    query = scope.get("query_string", b"")
    return path.decode("latin-1") + (f"?{query.decode('latin-1')}" if query else "")


def _host_name(host):
    """The name of a Host header, without its port."""
    host = host.strip().lower()
    if host.startswith("["):
        return host.partition("]")[0] + "]"
    return host.partition(":")[0]


def _json(body):
    return json.dumps(body, ensure_ascii=False).encode(), [(b"content-type", b"application/json")]


def _refusal(verdict, reason, status=403, rule=None):
    return _Answer(status, verdict, *_json({"verdict": verdict, "reason": reason}), reason, rule)


def _label(exit_):
    return "diretta" if exit_ is None else f"{exit_[0]}:{exit_[1]}"


def _seconds(s):
    return f"{s:.1f} s".replace(".", ",")
