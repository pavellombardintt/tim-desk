"""The agent lane (8480): the only way into the TIM network for the coding agent.

- `/https://host/path?query`: the request, as the agent sent it, to that host, once the guard allows it and the level
  the host needs is up, with each {{secret:NAME}} filled in with the value of the host's environment and, to a
  Kibana, that environment's credential in place of any `Authorization`. It leaves as the user lane's requests do:
  through the exits of the corporate PAC in order, DIRECT as the last; no redirects followed.
- `GET /status`: the container, the 1st and 2nd level, the gcloud login (asked to gcloud, so that an expired one
  shows) and the hosts of the environments.

Every answer carries `X-Desk-Verdict` and goes through the Desk secrets' masks; the Desk's refusals are 403 with
`{verdict, reason}`. Every request is a Registro row (method, URL, verdict, status, duration), never bodies. Only the
agent's scripts and tools use it: a request from a web page (an `Origin`, or a host name other than loopback's) is
refused."""

import json
from dataclasses import dataclass, field

import httpx
from starlette.requests import Request

from tim_desk.configuration import ENVIRONMENTS, environment_of, kibana_of
from tim_desk.connection import LEVEL_LABELS, LEVELS
from tim_desk.desk_secrets import SecretError, fill, placeholders
from tim_desk.guard import ALLOW, CONFIRM, DENY, decide
from tim_desk.registro import AGENT_LANE, DESK

OFFLINE = "offline"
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
    def __init__(self, *, connection, configuration, desk_secrets, upstreams, proxied, registro, clock, own_hosts):
        self._connection = connection
        self._configuration = configuration
        self._secrets = desk_secrets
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
        mask = self._secrets.mask
        body = mask(answer.body)
        headers = [(k, mask(v)) for k, v in answer.headers]
        await send({
            "type": "http.response.start", "status": answer.status,
            "headers": [*headers, (b"content-length", str(len(body)).encode()),
                        (VERDICT.encode(), answer.verdict.encode())],
        })  # fmt: skip
        await send({"type": "http.response.body", "body": body})
        self._record(scope["method"], target, answer, started)

    async def _forward(self, method, received_headers, body, url):
        doc = self._configuration.read()
        decision = decide(method, url, doc["shared"], self._own)
        if decision.decision == DENY:
            return _refusal(DENY, decision.reason, rule=decision.rule)
        if decision.decision == CONFIRM:
            return _refusal(DENY, NEEDS_CONFIRMATION.format(reason=decision.reason), rule=decision.rule)
        host = httpx.URL(url).host
        if level := self._connection.down_level_for(host):
            reason = f"{LEVEL_LABELS[level]} giù: chiedi all'utente di ricollegarsi"
            return _refusal(OFFLINE, reason, rule=decision.rule)
        headers = [(k, v) for k, v in received_headers.raw if k.decode("latin-1").lower() not in _DROPPED]
        kibana = kibana_of(host, doc["shared"])
        if names := placeholders(url.encode("latin-1"), body, *(v for _, v in headers)):
            # A search script could give a value back changed, past the masks; Kibana needs none of them anyway.
            if kibana is not None:
                reason = "i segnaposto {{secret:…}} non vanno a Kibana: il suo segreto lo mette il Desk"
                return _refusal(DENY, reason, rule=decision.rule)
            environment = environment_of(host, doc["shared"])
            if environment is None:
                reason = f"{host} non è in nessun ambiente: i segnaposto {{{{secret:…}}}} non hanno un valore"
                return _refusal(DENY, reason, rule=decision.rule)
            values = {}
            for name in names:
                try:
                    values[name] = self._secrets.reveal(name, environment)
                except SecretError as e:
                    self._registro.add(
                        DESK, f"Corsia agente: segnaposto {{{{secret:{name}}}}} senza valore per {environment}"
                    )
                    return _refusal(DENY, f"{{{{secret:{name}}}}}: {e}", rule=decision.rule)
            for name in values:
                self._secrets.mark_used(name, environment)
            url = fill(url.encode("latin-1"), values, encoded=True).decode("latin-1")
            headers = [(k, fill(v, values)) for k, v in headers]
            body = fill(body, values)
        if kibana is not None:
            try:
                secret, authorization = self._secrets.kibana_authorization(kibana, doc["personal"]["matricola"])
            except SecretError as e:
                reason = f"Kibana {kibana} senza il suo segreto ({e}): chiedi all'utente di completare la Configurazione"
                return _refusal(DENY, reason, rule=decision.rule)
            if any(k.lower() == b"authorization" for k, _ in headers):
                self._registro.add(DESK, f"Corsia agente: Authorization verso Kibana {kibana} sostituito con {secret}")
                headers = [(k, v) for k, v in headers if k.lower() != b"authorization"]
            headers.append((b"authorization", authorization.encode()))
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
            if kibana is not None:
                mark = self._secrets.mark_rejected if response.status_code == 401 else self._secrets.mark_used
                mark(secret, kibana)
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
        # Up since the login, but Google may want it again: only gcloud knows.
        await self._connection.check_gcloud()
        levels = self._connection.snapshot()["levels"]
        environments = self._configuration.read()["shared"]["environments"]
        return {
            "container": {"state": "up"},
            **{k: levels[k] for k in LEVELS},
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
