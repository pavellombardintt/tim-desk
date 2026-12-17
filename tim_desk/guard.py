"""The guard: the only place where the agent's rules live. A pure decision on one agent lane request, from its method
and URL and the configuration: `allow`, `confirm` or `deny`, with the reason and the rule.

In order:
1. Loopback and the container itself, on any port, are denied: the agent lane never reaches the page or the Desk.
2. Produzione (its hosts and its Kibana) always needs a confirmation, reads included.
3. The Kibana of collaudo: reads pass, writes need a confirmation. Through Kibana's console proxy, Elasticsearch GET and
   HEAD and the search endpoints (also as POST) are reads.
4. The hosts of collaudo pass on their path prefix (the evo Wonderful services); another path on them is denied.
5. Any other host is denied.

The hosts come from the configuration, the rules are the evo-access v1 ones (scripts/guard.ps1 of that skill)."""

import ipaddress
import re
import socket
from dataclasses import dataclass
from urllib.parse import parse_qs

import httpx

from tim_desk.configuration import host_matches, host_rules

ALLOW, CONFIRM, DENY = "allow", "confirm", "deny"
# Names that lead to the PC or to the podman machine from inside the container.
_HOST_NAMES = {"localhost", "host.containers.internal", "host.docker.internal", "gateway.containers.internal"}
_READS = {"GET", "HEAD"}
# The only Elasticsearch endpoints a POST may reach as a read: searches, as the last segment of the path.
_ES_SEARCHES = {"_search", "_msearch", "_count", "_field_caps"}
# A path the host may read otherwise than the guard: dot segments (also with ";…", as Tomcat reads them), encoded
# dots, slashes and semicolons, backslashes.
_TRICKY_PATH = re.compile(r"(^|/)\.\.?(;[^/]*)?(/|$)|%2e|%2f|%3b|%5c|\\", re.IGNORECASE)


@dataclass(frozen=True)
class Decision:
    decision: str
    reason: str
    rule: str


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
        return Decision(DENY, f"{host} è il PC o il container stesso: la corsia agente non ci va, su nessuna porta",
                        "loopback")  # fmt: skip
    if not host or u.scheme != "https":
        return Decision(DENY, f"non è un URL https: {url}", "https")
    environments = shared["environments"]
    prod = environments["produzione"]
    if _kibana_host(prod["kibana"]) == host or any(host_matches(p, host) for p, _ in host_rules(prod["hosts"])):
        return Decision(CONFIRM, f"produzione ({host})", "produzione")
    coll = environments["collaudo"]
    if _kibana_host(coll["kibana"]) == host:
        return _kibana(method, u)
    path = u.raw_path.decode("ascii", "replace").split("?")[0]
    rules = [(p, prefix) for p, prefix in host_rules(coll["hosts"]) if host_matches(p, host)]
    if rules:
        if _TRICKY_PATH.search(path):
            return Decision(DENY, f"percorso {path} non ammesso su {host}", "percorso")
        for pattern, prefix in rules:
            if prefix is None or path.startswith(prefix):
                return Decision(ALLOW, f"collaudo: {pattern}{prefix or ''}", "collaudo")
        return Decision(DENY, f"percorso {path} non ammesso su {host}", "percorso")
    return Decision(DENY, f"{host} non è un host di collaudo né di produzione della configurazione", "host sconosciuto")


def _kibana(method, u):
    if u.path == "/api/console/proxy":
        query = parse_qs(u.query.decode("ascii", "replace"))
        es_method = (query.get("method") or [""])[0].upper()
        es_path = (query.get("path") or [""])[0]
        last = es_path.split("?")[0].rstrip("/").rpartition("/")[2]
        if es_method in _READS or (es_method == "POST" and last in _ES_SEARCHES):
            return Decision(ALLOW, f"lettura Elasticsearch {es_method} {es_path}", "kibana")
        return Decision(CONFIRM, f"scrittura Elasticsearch: {es_method} {es_path}", "kibana")
    if method in _READS:
        return Decision(ALLOW, "lettura Kibana", "kibana")
    return Decision(CONFIRM, f"scrittura Kibana: {method} {u.path}", "kibana")


def _kibana_host(value):
    """The host of a Kibana of the configuration, written as a name or as an address (https://…:port/…)."""
    name = re.sub(r"^[a-z][a-z0-9+.-]*://", "", value.strip().lower())
    return re.split(r"[/:?#]", name, maxsplit=1)[0] or None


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
