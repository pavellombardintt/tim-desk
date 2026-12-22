"""The transaction engine: the transaction path of one transaction, from the Kibana of one environment, and "Trova la
transaction" on the API gateway's records.

One query shape for both environments: Discover's search API (`POST /internal/search/es`, as Kibana 7.17 on evo and
8.19 on green both take it) with `match_phrase`, which works on evo's text-and-keyword fields and on green's text-only
ones; it matches whole words in order, so a URL text is a line number or a path piece, not part of one. The rules are
fixed here: the gateway's and the containers' indices of each environment, the fields read, the order of the records,
how they group into exchanges and which record is the first bad one. An environment adds only its Kibana (from the
configuration) and the Desk secret Kibana takes.

The page's searches are the user's own action: they leave through the user lane, with no guard and no confirmations,
green included."""

import fnmatch
import json
import re
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import urlsplit

import httpx

from tim_desk.configuration import ENVIRONMENTS
from tim_desk.desk_secrets import SecretError
from tim_desk.messages import CodedError, msg

TIMEOUT = httpx.Timeout(60, connect=15)
PATH_SIZE = 1000  # records of one transaction: far more than any path
# The windows of a search: around a known time (a call's, a found transaction's), or back from now.
AROUND = 5 * 60
WINDOWS = {"24h": 24 * 3600, "7d": 7 * 24 * 3600, "30d": 30 * 24 * 3600}
FIND_MINUTES = 60  # the widest window of Trova, on each side of its time
FIND_SIZE = 500  # gateway records: two per call


@dataclass(frozen=True)
class _Indices:
    gateway: str  # the API gateway's agw_request / agw_response
    services: str  # the containers' lines: the wf-* BFFs and the bu-* providers


# Evo writes daily indices, green data streams, with the gateway in differently named places (wf-docs log-search.md).
INDICES = {
    "collaudo": _Indices("fly.channel.application.business.json-*", "fly.channel.business.application-*"),
    "produzione": _Indices("fly.channel.business.application.json", "fly.channel.business.application"),
}
_PATH_FIELDS = [
    "@timestamp", "kubernetes.container.name", "Evento.log_type", "Evento.apiProxyName", "Evento.service_operation",
    "Evento.external_service", "Evento.external_operation", "Evento.external_attempt", "Evento.http_status_code",
    "Evento.http_method", "Evento.error_code", "Evento.error_description", "Evento.elapsed_time", "Evento.url",
    "Evento.log_level", "Evento.message",
]  # fmt: skip
_ID_FIELD = ["Evento.transaction_id"]
# The order of records written in the same millisecond: the steps of wf-docs log-search.md §3; any other line ranks
# as us_internal.
_RANK = {"agw_request": 0, "us_request": 1, "ext_request": 2, "ext_response": 3, "us_internal": 4,
         "us_response": 5, "agw_response": 6}  # fmt: skip
_OTHER_RANK = _RANK["us_internal"]
# A gateway's own refusal (GW013, …): the call never reached a BFF. GWBUS_* is the BFF's answer passed on.
_GATEWAY_REFUSAL = re.compile(r"GW\d")
_PROXY_MODULE = re.compile(r"WF-[A-Za-z0-9]+-(wf-[a-z0-9]+)", re.IGNORECASE)
# Not among a record's fields: its bodies and headers open only on request, and the whole line as written (message)
# holds them too.
_NOT_FIELDS = ("Evento.body_", "Evento.headers_", "headers_obj", "headers_req_obj", "headers_res_obj", "message",
               "log.original", "event.original")  # fmt: skip
# Where a record keeps its headers: a BFF's as a JSON text, the gateway's as an object.
_HEADERS = {
    "headers_req": ("Evento.headers_req", "headers_obj", "headers_req_obj"),
    "headers_res": ("Evento.headers_res", "headers_res_obj"),
}
# Masked by name, in any case and with or without "-" and "_": in a header or a field.
_SENSITIVE = {"authorization", "proxyauthorization", "cookie", "setcookie", "sessionjwt", "xapikey", "apikey",
              "password"}  # fmt: skip
_SENSITIVE_IN_TEXT = re.compile(
    r"""(["']?(?:proxy[-_]?)?(?:authorization|cookie|set[-_]?cookie|session[-_]?jwt|x[-_]?api[-_]?key|api[-_]?key|password)["']?\s*[:=]\s*["']?)([^"',;}\n]+)""",
    re.IGNORECASE,
)


def _masked(name, value):
    if re.sub(r"[-_]", "", str(name).lower()) not in _SENSITIVE or value in (None, ""):
        return value
    scheme, space, _ = str(value).partition(" ")
    return f"{scheme} ***" if space else "***"


def _headers(value):
    """Headers as name -> value, the sensitive ones masked; a text that is not JSON stays text, masked by pattern."""
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return _SENSITIVE_IN_TEXT.sub(lambda m: m[1] + _masked("authorization", m[2]), value)
    if isinstance(value, dict):
        return {k: _masked(k, v) for k, v in value.items()}
    return value


def _flat(source, prefix=""):
    for key, value in source.items():
        if isinstance(value, dict) and value:
            yield from _flat(value, f"{prefix}{key}.")
        else:
            yield f"{prefix}{key}", value


class TransactionError(CodedError):
    def __init__(self, code_or_message, http_status=400, **params):
        super().__init__(code_or_message, **params)
        self.status = http_status


def _field(source, dotted):
    for key in dotted.split("."):
        if not isinstance(source, dict) or key not in source:
            return None
        source = source[key]
    return source


def _int(value):
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return None


def _seconds(timestamp):
    return datetime.fromisoformat(str(timestamp).replace("Z", "+00:00")).timestamp()


@dataclass
class _Record:
    key: str  # index/id: what the page asks again for the record's fields
    at: float
    container: str | None
    log_type: str
    evento: dict

    def get(self, name):
        value = self.evento.get(name)
        return None if value in (None, "") else value

    @property
    def status(self):
        return _int(self.get("http_status_code"))

    @property
    def bad(self):
        """The record says something went wrong: an error status, an error code, an ERROR line."""
        code = self.get("error_code")
        return (
            (self.status is not None and self.status >= 400)
            or (code is not None and code != "OK" and not str(code).endswith("_OK"))
            or str(self.get("log_level") or "").upper() == "ERROR"
        )


def _records(hits):
    out = []
    for h in hits:
        s = h.get("_source") or {}
        out.append(_Record(
            key=f"{h['_index']}/{h['_id']}", at=_seconds(s["@timestamp"]),
            container=_field(s, "kubernetes.container.name"), log_type=str(_field(s, "Evento.log_type") or ""),
            evento=s.get("Evento") or {},
        ))  # fmt: skip
    out.sort(key=lambda r: (r.at, _RANK.get(r.log_type, _OTHER_RANK)))
    return out


def _row(who, what, records, request=None, response=None, attempt=None):
    """One row of the path: a request with its response, or one line."""
    answer = response or request or records[0]
    code = (response and response.get("error_code")) or (request and request.get("error_code"))
    return {
        "at": records[0].at, "who": who, "what": what, "attempt": attempt, "status": answer.status,
        "error_code": code if response or request else answer.get("error_code"),
        "elapsed": _int(answer.get("elapsed_time")), "level": answer.get("log_level"),
        "records": [r.key for r in records], "bad": any(r.bad for r in records),
    }  # fmt: skip


def _pairs(records, same):
    """(request, response) in order: each response goes with the first earlier request of the same call left open."""
    pairs, open_ = [], []
    for r in records:
        if r.log_type.endswith("_request"):
            pair = [r, None]
            pairs.append(pair)
            open_.append(pair)
        else:
            pair = next((p for p in open_ if same(p[0], r)), None)
            if pair is None:
                pairs.append([None, r])
            else:
                pair[1] = r
                open_.remove(pair)
    return pairs


def _url_path(url):
    if not url:
        return ""
    parts = urlsplit(url)
    return parts.path + (f"?{parts.query}" if parts.query else "") if parts.scheme else url


def _exchanges(records):
    gateway = [r for r in records if r.log_type.startswith("agw_")]
    bffs = {}
    others = {}
    for r in records:
        if r.log_type.startswith("agw_"):
            continue
        if r.container and (r.log_type.startswith(("us_", "ext_"))):
            bffs.setdefault(r.container, []).append(r)
        else:
            others.setdefault(r.container or "senza container", []).append(r)
    exchanges = []
    if gateway:
        rows = []
        for request, response in _pairs(gateway, lambda a, b: True):
            first = request or response
            method = first.get("http_method") or ""
            rows.append(_row("bot → gateway", f"{method} {_url_path(first.get('url'))}".strip(),
                             [r for r in (request, response) if r], request, response))  # fmt: skip
        name = next((r.get("apiProxyName") for r in gateway if r.get("apiProxyName")), "gateway")
        exchanges.append({"kind": "gateway", "name": name, "at": gateway[0].at, "rows": rows})
    for container, own in bffs.items():
        inbound = [r for r in own if r.log_type in ("us_request", "us_response")]
        rest = [r for r in own if r not in inbound]
        rows = []
        for request, response in _pairs(inbound, lambda a, b: True):
            first = request or response
            caller = _caller(records, container, first.at) if request else "?"
            operation = (request and request.get("service_operation")) or (response and response.get("service_operation"))
            rows.append(_row(f"{caller} → {container}", operation or _url_path(first.get("url")),
                             [r for r in (request, response) if r], request, response))  # fmt: skip
        calls = [r for r in rest if r.log_type in ("ext_request", "ext_response")]
        lines = [r for r in rest if r not in calls]
        children = []
        same_call = lambda a, b: all(a.get(k) == b.get(k) for k in ("external_service", "external_operation",  # noqa: E731
                                                                     "external_attempt"))  # fmt: skip
        for request, response in _pairs(calls, same_call):
            first = request or response
            children.append(_row(f"{container} → {first.get('external_service') or '?'}",
                                 first.get("external_operation") or _url_path(first.get("url")),
                                 [r for r in (request, response) if r], request, response,
                                 attempt=_int(first.get("external_attempt"))))  # fmt: skip
        for r in lines:
            children.append(_row(container, r.get("message") or r.log_type, [r]))
        children.sort(key=lambda row: row["at"])
        exchanges.append({"kind": "bff", "name": container, "at": own[0].at, "rows": rows + children})
    for container, own in others.items():
        rows = [_row(container, r.get("message") or r.log_type or "riga", [r]) for r in own]
        exchanges.append({"kind": "provider", "name": container, "at": own[0].at, "rows": rows})
    exchanges.sort(key=lambda x: x["at"])
    return exchanges


def _caller(records, container, at):
    """Who called a BFF: another BFF with a provider call open at that moment, or else the gateway."""
    open_ = {}
    for r in records:
        if r.at > at:
            break
        if r.container and r.container != container and r.log_type in ("ext_request", "ext_response"):
            call = (r.container, r.get("external_service"), r.get("external_operation"), r.get("external_attempt"))
            if r.log_type == "ext_request":
                open_[call] = r.container
            else:
                open_.pop(call, None)
    return next(reversed(open_.values()), "gateway")


def _messages(records):
    """What the path says without guessing: a gateway refusal, a BFF the gateway reached that left no rows."""
    messages, missing = [], []
    containers = {r.container for r in records if r.container}
    for r in records:
        if r.log_type != "agw_response":
            continue
        code = r.get("error_code") or ""
        if _GATEWAY_REFUSAL.match(code):
            messages.append(msg("tx_gateway_refused", code=code))
            continue
        m = _PROXY_MODULE.match(r.get("apiProxyName") or "")
        if m and m[1].lower() not in containers and m[1].lower() not in missing:
            missing.append(m[1].lower())
            messages.append(msg("tx_bff_missing", bff=m[1].lower()))
    return messages, missing


class TransactionPaths:
    def __init__(self, *, configuration, desk_secrets, connection, proxy, clock):
        self._configuration = configuration
        self._secrets = desk_secrets
        self._connection = connection
        self._proxy = proxy  # the user lane
        self._clock = clock

    async def path(self, environment, transaction_id, window="24h", at=None):
        transaction_id = (transaction_id or "").strip()
        if not transaction_id:
            raise TransactionError("tx_missing_id")
        span = self._window(window, at)
        indices = INDICES[_environment(environment)]
        hits = await self._search(environment, f"{indices.gateway},{indices.services}", {
            "size": PATH_SIZE, "sort": [{"@timestamp": {"order": "asc"}}], "_source": _PATH_FIELDS,
            "query": {"bool": {"filter": [{"match_phrase": {"Evento.transaction_id": transaction_id}}, _range(span)]}},
        })  # fmt: skip
        records = _records(hits["hits"])
        messages, missing = _messages(records)
        first_bad = next((r.key for r in records if r.bad), None)
        return {
            "environment": environment, "id": transaction_id, "window": span, "total": _total(hits),
            "cut": _total(hits) > len(records), "exchanges": [{k: v for k, v in x.items() if k != "at"}
                                                              for x in _exchanges(records)],
            "first_bad": first_bad, "messages": messages, "missing": missing,
            "wider": _wider(span["name"]) if not records else None,
        }  # fmt: skip

    def _window(self, name, at):
        if name == "around":
            if at is None:
                raise TransactionError("tx_around_needs_time")
            return {"name": name, "from": at - AROUND, "to": at + AROUND}
        if name not in WINDOWS:
            raise TransactionError("tx_unknown_window", window=name)
        now = self._clock.now()
        return {"name": name, "from": now - WINDOWS[name], "to": now}

    async def find(self, environment, proxy="", url="", at=None, minutes=5):
        """Find transaction: the API gateway's calls on a proxy and with a text in their URL (for example the line),
        `minutes` around `at` (now, if not given), the newest first."""
        proxy, url = (proxy or "").strip(), (url or "").strip()
        if not proxy and not url:
            raise TransactionError("tx_find_missing_filter")
        if not 1 <= minutes <= FIND_MINUTES:
            raise TransactionError("tx_find_minutes_range", max=FIND_MINUTES)
        at = self._clock.now() if at is None else at
        span = {"name": "find", "from": at - minutes * 60, "to": at + minutes * 60}
        wanted = [{"match_phrase": {f"Evento.{field}": text}} for field, text in (("apiProxyName", proxy), ("url", url))
                  if text]  # fmt: skip
        either = [{"match_phrase": {"Evento.log_type": t}} for t in ("agw_request", "agw_response")]
        hits = await self._search(environment, INDICES[_environment(environment)].gateway, {
            "size": FIND_SIZE, "sort": [{"@timestamp": {"order": "desc"}}], "_source": _PATH_FIELDS + _ID_FIELD,
            "query": {"bool": {"filter": [_range(span), {"bool": {"should": either, "minimum_should_match": 1}},
                                          *wanted]}},
        })  # fmt: skip
        candidates = {}
        for h in hits["hits"]:
            source = h.get("_source") or {}
            tx = _field(source, "Evento.transaction_id")
            if not tx:
                continue
            record = _records([h])[0]
            c = candidates.setdefault(tx, {"id": tx, "at": record.at, "proxy": None, "method": None, "url": None,
                                           "status": None, "error_code": None})  # fmt: skip
            c["proxy"] = c["proxy"] or record.get("apiProxyName")
            c["method"] = c["method"] or record.get("http_method")
            c["url"] = c["url"] or record.get("url")
            if record.log_type == "agw_request":
                c["at"] = record.at
            else:
                c["status"], c["error_code"] = record.status, record.get("error_code")
        return {
            "environment": environment, "window": span, "cut": _total(hits) > len(hits["hits"]),
            "candidates": sorted(candidates.values(), key=lambda c: c["at"], reverse=True),
        }  # fmt: skip

    async def record(self, environment, key):
        """A record's fields, without its bodies and headers, and with sensitive values masked."""
        source = await self._record(environment, key)
        fields = {k: _masked(k.rpartition(".")[2], v) for k, v in _flat(source) if not k.startswith(_NOT_FIELDS)}
        return {"key": key, "fields": dict(sorted(fields.items()))}

    async def bodies(self, environment, key):
        """A record's bodies, in clear for the user, and its headers with the sensitive ones masked by name."""
        source = await self._record(environment, key)
        return {
            "key": key,
            "body_req": _field(source, "Evento.body_req"),
            "body_res": _field(source, "Evento.body_res"),
            **{side: _headers(next((v for f in names if (v := _field(source, f)) not in (None, "")), None))
               for side, names in _HEADERS.items()},
        }  # fmt: skip

    async def _record(self, environment, key):
        index, _, id_ = (key or "").partition("/")
        indices = INDICES[_environment(environment)]
        if not id_ or not any(fnmatch.fnmatchcase(index, p) or fnmatch.fnmatchcase(index, f".ds-{p}-*")
                              for p in (indices.gateway, indices.services)):  # fmt: skip
            raise TransactionError("tx_not_a_record", key=key)
        hits = await self._search(environment, index, {"size": 1, "query": {"ids": {"values": [id_]}}})
        if not hits["hits"]:
            raise TransactionError("tx_record_not_found", http_status=404, environment=environment, key=key)
        return hits["hits"][0].get("_source") or {}

    # ---- the adapter of an environment: its Kibana, its indices, its Desk secret ----

    async def _search(self, environment, index, body):
        doc = self._configuration.read()
        kibana = doc["shared"]["environments"][environment]["kibana"].strip()
        if not kibana:
            raise TransactionError("tx_kibana_not_configured", environment=environment)
        base = (kibana if "://" in kibana else f"https://{kibana}").rstrip("/")
        host = httpx.URL(base).host
        if level := self._connection.down_level_for(host):
            raise TransactionError("tx_level_down", http_status=503, level=msg(f"level.{level}"), environment=environment)
        try:
            secret, authorization = self._secrets.kibana_authorization(environment, doc["personal"]["matricola"])
        except SecretError as e:
            raise TransactionError("tx_kibana_missing_secret", environment=environment, detail=e.message) from None
        headers = {
            "Authorization": authorization, "x-elastic-internal-origin": "kibana", "elastic-api-version": "1",
            "kbn-xsrf": "tim-desk",
        }  # fmt: skip
        # Through the user lane, as the user's own browser would; the TIM CA is not public, as on the agent lane.
        async with httpx.AsyncClient(proxy=self._proxy, verify=False, trust_env=False, timeout=TIMEOUT) as client:
            try:
                r = await client.post(f"{base}/internal/search/es", headers=headers,
                                      json={"params": {"index": index, "body": body}})  # fmt: skip
            except httpx.HTTPError as e:
                raise TransactionError("tx_kibana_unreachable", http_status=502, environment=environment,
                                       detail=str(e) or type(e).__name__) from None  # fmt: skip
        if r.status_code == 401:
            self._secrets.mark_rejected(secret, environment)
            raise TransactionError("tx_kibana_rejected", http_status=502, environment=environment, secret=secret)
        if not r.is_success:
            raise TransactionError("tx_kibana_status", http_status=502, environment=environment, status=r.status_code,
                                   detail=_error_text(r))  # fmt: skip
        self._secrets.mark_used(secret, environment)
        return r.json()["rawResponse"]["hits"]


def _environment(environment):
    if environment not in ENVIRONMENTS:
        raise TransactionError("tx_unknown_environment", environment=environment)
    return environment


def _range(span):
    return {"range": {"@timestamp": {"gte": int(span["from"] * 1000), "lte": int(span["to"] * 1000),
                                     "format": "epoch_millis"}}}  # fmt: skip


def _total(hits):
    """Kibana 7 gives the total as a number, Kibana 8 as {value, relation}."""
    total = hits.get("total", 0)
    return total["value"] if isinstance(total, dict) else total


def _wider(name):
    order = ["around", *WINDOWS]
    i = order.index(name) if name in order else len(order) - 1
    return order[i + 1] if i + 1 < len(order) else None


def _error_text(r):
    try:
        data = r.json()
    except ValueError:
        return r.text.strip()[:300]
    return str(data.get("message") or data)[:300] if isinstance(data, dict) else str(data)[:300]
