# PROTOTYPE: the HTTP rules of evo-access guard.ps1, ported as they are. allow / confirm / deny.
import re
from urllib.parse import urlsplit, parse_qs

EVO_ALLOW = [
    (r"^wf-[a-z]+-tim-bu-be-evo\.micros-coll\.gcloud\.telecomitalia\.local$", ["/"]),
    (r"^keycloak-bu-evo\.micros-coll\.gcloud\.telecomitalia\.local$", [
        "/auth/realms/TIM/wonderful/",
        "/auth/realms/TIM/mytim-business-authenticator/token",
        "/auth/realms/TIM/mytim-business-authenticator/userInfo"]),
    (r"^apitestbusiness\.tim\.it$", [
        "/auth/oauth/bot/v1/",
        "/auth/oauth/v2/token",
        "/openid/connect/v1/userinfo",
        "/openid/connect/bot/v1/",
        "/cbe/wf/"]),
]
KIBANA_HOST = "kibana-apigee-cbe-coll.telecomitalia.local"
PROD_HOSTS = [r"\.micros\.gcloud\.telecomitalia\.local$", r"^apibusiness\.tim\.it$", r"^api\.timbusiness\.it$",
              r"prod", r"^10\.111\."]
ES_SEARCH_PATH = r"(^|/)(_search|_msearch|_count|_field_caps)(\?|$)"


def decide(url: str, method: str) -> tuple[str, str]:
    u = urlsplit(url)
    if u.scheme != "https" or not u.hostname:
        return "deny", f"not an https URL: {url}"
    host, path, method = u.hostname.lower(), u.path or "/", method.upper()
    for p in PROD_HOSTS:
        if re.search(p, host):
            return "confirm", f"GREEN / PRODUZIONE ({host})"
    if host == KIBANA_HOST:
        if path == "/api/console/proxy":
            q = parse_qs(u.query)
            es_method = q.get("method", [""])[0].upper()
            es_path = q.get("path", [""])[0]
            if es_method in ("GET", "HEAD") or (es_method == "POST" and re.search(ES_SEARCH_PATH, es_path)):
                return "allow", f"Elasticsearch read {es_method} {es_path}"
            return "confirm", f"scrittura Elasticsearch: {es_method} {es_path}"
        if method in ("GET", "HEAD"):
            return "allow", "Kibana read"
        return "confirm", f"scrittura Kibana: {method} {path}"
    for host_re, prefixes in EVO_ALLOW:
        if re.search(host_re, host):
            if any(path.startswith(p) for p in prefixes):
                return "allow", f"evo Wonderful: {host}"
            return "deny", f"path {path} not allowed on {host}"
    return "deny", f"host {host} is not an evo Wonderful service"
