"""The guard: the only place where the agent's rules live. A pure decision on one agent lane request, from its method
and URL and the configuration: `allow`, `confirm` or `deny`, with the reason and the rule.

In order:
1. Loopback and the container itself, on any port, are denied: the agent lane never reaches the page or the Desk.
2. Produzione (its hosts and its Kibana) always needs a confirmation, reads included. On its Kibana, reads are only
   the Discover APIs (also as POST); anything else there is a write.
3. The Kibana of collaudo: reads pass, writes need a confirmation. Through Kibana's console proxy, Elasticsearch GET and
   HEAD and the search endpoints (also as POST) are reads.
4. The hosts of collaudo pass on their path prefix (the evo Wonderful services); another path on them is denied.
5. Any other host is denied.

A confirmation comes with a sentence for the user, saying what the agent wants. The hosts come from the configuration,
the rules are the evo-access v1 ones (scripts/guard.ps1 of that skill)."""

import ipaddress
import re
import socket
from dataclasses import dataclass
from urllib.parse import parse_qs

import httpx

from tim_desk.configuration import environment_of, host_matches, host_rules, kibana_of
from tim_desk.messages import msg

ALLOW, CONFIRM, DENY = "allow", "confirm", "deny"
# Names that lead to the PC or to the podman machine from inside the container.
_HOST_NAMES = {"localhost", "host.containers.internal", "host.docker.internal", "gateway.containers.internal"}
_READS = {"GET", "HEAD"}
# The only Elasticsearch endpoints a POST may reach as a read: searches, as the last segment of the path.
_ES_SEARCHES = {"_search", "_msearch", "_count", "_field_caps"}
# The Discover APIs of a Kibana 8, in a space or not: the only reads on the Kibana of produzione, GET or POST.
_DISCOVER = re.compile(
    r"(/s/[a-z0-9_-]+)?/internal/(search/[a-z]+(/[^/]+)?|bsearch|data_views/_fields_for_wildcard"
    r"|index-pattern-management/resolve_index/[^/]+)/?"
)
_DISCOVER_METHODS = {"GET", "HEAD", "POST"}
# A path the host may read otherwise than the guard: dot segments (also with ";…", as Tomcat reads them), encoded
# dots, slashes and semicolons, backslashes.
_TRICKY_PATH = re.compile(r"(^|/)\.\.?(;[^/]*)?(/|$)|%2e|%2f|%3b|%5c|\\", re.IGNORECASE)


@dataclass(frozen=True)
class Decision:
    decision: str
    reason: str  # plain English, for agent-lane answers
    rule: str
    sentence: dict | None = None  # coded message for the user (Confirmations and Windows toast)
    guard_message: dict | None = None  # coded message for the confirmation's details


def own_hosts():
    """The container's own names and addresses, as the agent lane could call them."""
    name = socket.gethostname()
    hosts = {name.lower()}
    try:
        _, aliases, addresses = socket.gethostbyname_ex(name)
        hosts.update(a.lower() for a in aliases)
        hosts.update(addresses)
    except OSError:
        pass
    return frozenset(hosts)


def decide(method, url, shared, own):
    """`shared` is the shared configuration, `own` what own_hosts() gives."""
    method = method.upper()
    try:
        u = httpx.URL(url)
    except (httpx.InvalidURL, ValueError):
        u = None
    host = u.host.lower().rstrip(".") if u is not None else ""
    if host and _is_loopback_or_own(host, own):
        return Decision(DENY, f"{host} is this PC or the container itself: the agent lane never reaches it, on any port",
                        "loopback")  # fmt: skip
    if not host or u.scheme != "https":
        return Decision(DENY, f"not an https URL: {url}", "https")
    if environment_of(host, shared) == "produzione":
        if kibana_of(host, shared) == "produzione":
            return _green_kibana(method, u)
        sentence = msg("confirm_produzione_read" if method in _READS else "confirm_produzione_write", host=host)
        return Decision(CONFIRM, f"produzione ({host})", "produzione", sentence,
                        msg("guard_detail_produzione", host=host))  # fmt: skip
    if kibana_of(host, shared) == "collaudo":
        return _kibana(method, u)
    path = _path(u)
    collaudo = host_rules(shared["environments"]["collaudo"]["hosts"])
    rules = [(p, prefix) for p, prefix in collaudo if host_matches(p, host)]
    if rules:
        if _TRICKY_PATH.search(path):
            return Decision(DENY, f"path {path} is not allowed on {host}", "path")
        for pattern, prefix in rules:
            if prefix is None or path.startswith(prefix):
                return Decision(ALLOW, f"collaudo: {pattern}{prefix or ''}", "collaudo")
        return Decision(DENY, f"path {path} is not allowed on {host}", "path")
    return Decision(DENY, f"{host} is neither a collaudo nor a produzione host in the configuration", "unknown_host")


def _kibana(method, u):
    if u.path == "/api/console/proxy":
        query = parse_qs(u.query.decode("ascii", "replace"))
        es_method = (query.get("method") or [""])[0].upper()
        es_path = (query.get("path") or [""])[0]
        last = es_path.split("?")[0].rstrip("/").rpartition("/")[2]
        if es_method in _READS or (es_method == "POST" and last in _ES_SEARCHES):
            return Decision(ALLOW, f"Elasticsearch read {es_method} {es_path}", "kibana")
        return Decision(CONFIRM, f"Elasticsearch write: {es_method} {es_path}", "kibana",
                        msg("confirm_es_collaudo_write"),
                        msg("guard_detail_es_write", method=es_method, path=es_path))  # fmt: skip
    if method in _READS:
        return Decision(ALLOW, "Kibana read", "kibana")
    return Decision(CONFIRM, f"Kibana write: {method} {u.path}", "kibana",
                    msg("confirm_kibana_collaudo_write"),
                    msg("guard_detail_kibana_write", method=method, path=u.path))  # fmt: skip


def _green_kibana(method, u):
    path = _path(u)
    if method in _DISCOVER_METHODS and _DISCOVER.fullmatch(path) and not _TRICKY_PATH.search(path):
        return Decision(CONFIRM, f"produzione Kibana read (Discover): {method} {path}", "produzione",
                        msg("confirm_kibana_produzione_read"),
                        msg("guard_detail_kibana_produzione_read", method=method, path=path))  # fmt: skip
    return Decision(CONFIRM, f"produzione Kibana write: {method} {path}", "produzione",
                    msg("confirm_kibana_produzione_write"),
                    msg("guard_detail_kibana_produzione_write", method=method, path=path))  # fmt: skip


def _path(u):
    """The path as sent, still percent-encoded."""
    return u.raw_path.decode("ascii", "replace").split("?")[0]


def _is_loopback_or_own(host, own):
    if host in _HOST_NAMES or host.endswith(".localhost") or host in own:
        return True
    address = _address(host)
    if address is None:
        return False
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        address = address.ipv4_mapped
    return address.is_loopback or address.is_unspecified or str(address) in own


def _address(host):
    """The address a host stands for without DNS, also in the short forms a resolver takes (127.1, 0x7f.1, 2130706433)."""
    try:
        return ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        pass
    try:
        return ipaddress.IPv4Address(socket.inet_aton(host))
    except OSError:
        return None
