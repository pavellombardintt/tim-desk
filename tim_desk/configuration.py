"""The configuration: everything the Desk needs that is not a Desk secret, in one file under `%LOCALAPPDATA%\\tim-desk`
on the host, written by the page. The shared part is the same for every colleague and the only part exported; the
personal part belongs to one user."""

import ipaddress
import json
import os
import re
from dataclasses import dataclass
from pathlib import Path

from tim_desk.messages import CodedError, msg

CONFIG_FILE = "config.json"
# Not a field of the page's form: set once, at the end of the guided setup.
GUIDED_SETUP_COMPLETED = ("personal", "guided_setup_completed")
# Where the wrapper mounts %LOCALAPPDATA%\tim-desk in the container.
CONFIG_DIR = os.environ.get("TIM_DESK_CONFIG_DIR", "/config")
# Their hosts come from the configuration; each Desk secret has one value per environment.
ENVIRONMENTS = ("collaudo", "produzione")
# Supported page languages; empty means not yet chosen (the browser picks Italian if its language is Italian, else English).
LANGUAGES = ("", "it", "en")
# Supported page themes; empty follows the system light/dark preference.
THEMES = ("", "light", "dark")
_CHOICE_KINDS = {
    "language": (LANGUAGES, "config_invalid_language"),
    "theme": (THEMES, "config_invalid_theme"),
}
# A Kubernetes cluster of the user lane: name=project/location/cluster, as `gcloud container clusters get-credentials`
# takes them. The name makes the kube context tim-desk-<name>.
_CLUSTER = re.compile(r"([a-z0-9][a-z0-9-]*)=([a-z0-9][a-z0-9-]*)/([a-z0-9][a-z0-9-]*)/([a-z0-9][a-z0-9-]*)")
_DOMAIN = re.compile(r"\.?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*")
# A host of an environment, for the guard: a name, "*" standing for any part of one label (wf-*-evo.esempio.it) or
# ".domain" for every name under it, then optionally the path prefix the guard allows (api.esempio.it/cbe/wf/).
_HOST = re.compile(r"(\.?[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?(\.[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?)*)(/\S*)?")


@dataclass(frozen=True)
class KubeCluster:
    name: str
    project: str
    location: str
    cluster: str


def kube_clusters(doc):
    """The Kubernetes clusters of a configuration (as `Configuration.read` gives it), in order."""
    return [KubeCluster(*m.groups()) for v in doc["shared"]["clients"]["kube_clusters"] if (m := _CLUSTER.fullmatch(v))]


@dataclass(frozen=True)
class Field:
    path: tuple
    group: str
    # "text", "language", "list" (one value per line), "domains", "networks" (address ranges), "clusters" or "hosts"
    # (of an environment, with an optional path prefix)
    kind: str
    mandatory: bool = False

    @property
    def dotted(self):
        return ".".join(self.path)

    @property
    def message(self):
        return msg("config_field_full", group=msg(f"group.{self.group}"), label=msg(f"field.{self.dotted}"))


def _environment(name):
    return [
        Field(("shared", "environments", name, "hosts"), name, "hosts"),
        Field(("shared", "environments", name, "kibana"), name, "text"),
    ]


FIELDS = [
    Field(("shared", "level1", "gateway"), "level1", "text", mandatory=True),
    Field(("shared", "level1", "group"), "level1", "text", mandatory=True),
    Field(("shared", "level1", "user_domain"), "level1", "text"),
    Field(("shared", "level1", "domains"), "level1", "domains"),
    Field(("shared", "level1", "networks"), "level1", "networks"),
    Field(("shared", "level2", "server"), "level2", "text", mandatory=True),
    Field(("shared", "level2", "pins"), "level2", "list", mandatory=True),
    Field(("shared", "level2", "domains"), "level2", "domains"),
    Field(("shared", "level2", "networks"), "level2", "networks"),
    Field(("shared", "pac_url"), "corporate_network", "text"),
    *(f for name in ENVIRONMENTS for f in _environment(name)),
    Field(("shared", "clients", "gitlab"), "clients", "text"),
    Field(("shared", "clients", "kube_clusters"), "clients", "clusters"),
    Field(("personal", "matricola"), "personal", "text"),
    Field(("personal", "postman_folders"), "personal", "list"),
    Field(("personal", "chat_folders"), "personal", "list"),
    Field(("personal", "chat_model"), "personal", "text"),
    # Where the Desk's scripts on the host open the page (toasts, Apri TIM Desk): empty is the Windows default.
    Field(("personal", "browser"), "personal", "text"),
    # The user's language choice ("it", "en"), or empty before the first choice (the browser decides).
    Field(("personal", "language"), "personal", "language"),
    # The user's theme choice ("light", "dark"), or empty to follow the system preference.
    Field(("personal", "theme"), "personal", "theme"),
]
FIELDS_BY_PATH = {f.dotted: f for f in FIELDS}


class ConfigError(CodedError, ValueError):
    pass


def _get(doc, path):
    for key in path:
        if not isinstance(doc, dict) or key not in doc:
            return None
        doc = doc[key]
    return doc


def _put(doc, path, value):
    for key in path[:-1]:
        doc = doc.setdefault(key, {})
    doc[path[-1]] = value


def _clean(field, value):
    if field.kind == "text":
        if not isinstance(value, str):
            raise ConfigError("config_expect_text", field=field.message)
        return value.strip()
    if field.kind in _CHOICE_KINDS:
        if not isinstance(value, str):
            raise ConfigError("config_expect_text", field=field.message)
        allowed, err_code = _CHOICE_KINDS[field.kind]
        cleaned = value.strip().lower()
        if cleaned not in allowed:
            raise ConfigError(err_code, field=field.message, value=cleaned)
        return cleaned
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise ConfigError("config_expect_list", field=field.message)
    values = [v.strip() for v in value if v.strip()]
    if field.kind == "domains":
        # Several on one line, separated by spaces or commas, are as many lines.
        values = [_domain(field, v) for line in values for v in re.split(r"[\s,;]+", line) if v]
    if field.kind == "hosts":
        values = [_host(field, v) for v in values]
    if field.kind == "networks":
        for v in values:
            try:
                ipaddress.ip_network(v, strict=False)
            except ValueError:
                raise ConfigError("config_invalid_network", field=field.message, value=v) from None
    if field.kind == "clusters":
        for v in values:
            if not _CLUSTER.fullmatch(v):
                raise ConfigError("config_invalid_cluster", field=field.message, value=v)
    return values


def _domain(field, value):
    """A host name or a domain (".tim.it": the domain and every name under it); an address pasted whole keeps only
    its name."""
    name = re.sub(r"^[a-z][a-z0-9+.-]*://", "", value.strip().lower())
    name = re.split(r"[/:?#]", name, maxsplit=1)[0]
    if not _DOMAIN.fullmatch(name):
        raise ConfigError("config_invalid_domain", field=field.message, value=value)
    return name


def _host(field, value):
    """A host of an environment, without https:// and with its name in lower case; the path keeps its case."""
    rest = re.sub(r"^https?://", "", value.strip(), flags=re.IGNORECASE)
    name, slash, path = rest.partition("/")
    host = name.lower() + slash + path
    if not _HOST.fullmatch(host):
        raise ConfigError("config_invalid_host", field=field.message, value=value)
    return host


def host_rules(lines):
    """The hosts of an environment as (host pattern, path prefix or None)."""
    rules = []
    for line in lines:
        name, slash, path = line.partition("/")
        rules.append((name, slash + path if slash else None))
    return rules


def host_matches(pattern, host):
    """`host` is the name `pattern` stands for: "*" for any part of one label, a leading "." for every name under the
    domain."""
    host = host.rstrip(".")
    if pattern.startswith("."):
        return host == pattern[1:] or host.endswith(pattern)
    return re.fullmatch(re.escape(pattern).replace(r"\*", "[a-z0-9-]*"), host) is not None


def kibana_host(value):
    """The host of a Kibana of the configuration, written as a name or as an address (https://…:port/…)."""
    name = re.sub(r"^[a-z][a-z0-9+.-]*://", "", value.strip().lower())
    return re.split(r"[/:?#]", name, maxsplit=1)[0] or None


def kibana_of(host, shared):
    """The environment whose Kibana `host` is, or None."""
    host = host.lower().rstrip(".")
    return next((e for e in ENVIRONMENTS if kibana_host(shared["environments"][e]["kibana"]) == host), None)


def environment_of(host, shared):
    """The environment `host` belongs to, by its Kibana or its hosts (produzione first, as the guard), or None."""
    host = host.lower().rstrip(".")
    for e in ("produzione", "collaudo"):
        hosts = host_rules(shared["environments"][e]["hosts"])
        if kibana_of(host, shared) == e or any(host_matches(p, host) for p, _ in hosts):
            return e
    return None


def belongs(host, level):
    """The host is in the level's domains (a domain and its subdomains) or, as an address, in its networks."""
    host = host.rstrip(".")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        domains = (d.lower().strip().lstrip(".") for d in level["domains"])
        return any(host == d or host.endswith("." + d) for d in domains if d)
    return any(address in ipaddress.ip_network(n, strict=False) for n in level["networks"])


def _empty(field):
    return "" if field.kind in ("text", "language", "theme") else []


class Configuration:
    def __init__(self, config_dir):
        self._path = Path(config_dir) / CONFIG_FILE

    def _stored(self):
        try:
            return json.loads(self._path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {}

    def read(self):
        stored = self._stored()
        doc = {}
        for f in FIELDS:
            value = _get(stored, f.path)
            _put(doc, f.path, _empty(f) if value is None else value)
        return doc

    def guided_setup_completed(self):
        """When the guided setup was completed, or None."""
        return _get(self._stored(), GUIDED_SETUP_COMPLETED)

    def mark_guided_setup_completed(self, at):
        doc = self.read()
        _put(doc, GUIDED_SETUP_COMPLETED, at)
        self._write(doc)

    def _write(self, doc):
        if _get(doc, GUIDED_SETUP_COMPLETED) is None and (mark := self.guided_setup_completed()) is not None:
            _put(doc, GUIDED_SETUP_COMPLETED, mark)
        self._path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self._path.with_name(self._path.name + ".tmp")
        tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, self._path)

    def change(self, given, part=None):
        """Applies the fields present in `given` (only those of `part`, if given) and saves; returns the dotted paths
        of the fields whose value changed. Without `part` a field left out keeps its value; with `part` the whole part
        is replaced, a field left out is emptied."""
        doc = self.read()
        changed = []
        for f in FIELDS:
            if part and f.path[0] != part:
                continue
            value = _get(given, f.path)
            if value is None:
                if not part:
                    continue
                value = _empty(f)
            value = _clean(f, value)
            if value != _get(doc, f.path):
                _put(doc, f.path, value)
                changed.append(f.dotted)
        if changed:
            self._write(doc)
        return changed

    def missing(self, levels=None):
        """The mandatory fields not set (as Field objects): all of them, or only those of the given levels."""
        doc = self.read()
        return [
            f for f in FIELDS
            if f.mandatory and (levels is None or f.path[1] in levels) and not _get(doc, f.path)
        ]  # fmt: skip

    def shared(self):
        return {"shared": self.read()["shared"]}
