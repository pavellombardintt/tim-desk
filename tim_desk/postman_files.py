"""The Postman files of the Chiamate section: collections (v2.1) and Postman environments, read from the folders of the
personal configuration (mounted in the container by the wrapper) and from the files imported from the page, kept by
the Desk. They are read again at every look, so a change on disk shows at once; an edited call is saved back into its
own file, with the file's indentation and line ends, so that a repository like wf-configs gets a small diff."""

import hashlib
import json
import os
import re
from dataclasses import dataclass
from pathlib import Path, PurePosixPath, PureWindowsPath

# Where the wrapper mounts the folders of the personal configuration: C:\a\b on /host/c/a/b.
HOST_ROOT = PurePosixPath("/host")
IMPORTED = "collections"  # under the configuration's folder: %LOCALAPPDATA%\tim-desk\collections on the host
MAX_FILE = 50 * 1024 * 1024
_SKIPPED_DIRS = {".git", "node_modules", ".venv"}


def mounted(host_path):
    """Where the wrapper mounts a folder of the host in the container."""
    p = PureWindowsPath(host_path)
    if not p.drive:
        return Path(host_path)
    return Path(HOST_ROOT, p.drive.rstrip(":").lower(), *p.parts[1:])


class FileError(ValueError):
    pass


class Changed(Exception):
    """The file changed on disk since the page read the call."""


@dataclass
class _File:
    id: str
    path: Path
    folder: str  # as the configuration says it, or "importati"
    doc: dict


def _id(path):
    return hashlib.sha1(str(path).encode()).hexdigest()[:12]


def is_collection(doc):
    return isinstance(doc, dict) and isinstance(doc.get("info"), dict) and isinstance(doc.get("item"), list)


def is_environment(doc):
    return (
        isinstance(doc, dict) and isinstance(doc.get("values"), list) and isinstance(doc.get("name"), str)
        and doc.get("_postman_variable_scope", "environment") == "environment"
    )  # fmt: skip


class PostmanFiles:
    def __init__(self, configuration, config_dir, host_folder=mounted):
        self._configuration = configuration
        self._imported = Path(config_dir) / IMPORTED
        self._host_folder = host_folder

    def _folders(self):
        folders = [(f, self._host_folder(f)) for f in self._configuration.read()["personal"]["postman_folders"]]
        return [*folders, ("importati", self._imported)]

    def scan(self):
        """Every collection and Postman environment found, with the folders not found and the files not read."""
        collections, environments, missing, errors = [], [], [], []
        for label, folder in self._folders():
            if not folder.is_dir():
                if label != "importati":
                    missing.append(label)
                continue
            for path in _json_files(folder):
                try:
                    if path.stat().st_size > MAX_FILE:
                        continue
                    doc = json.loads(path.read_text(encoding="utf-8-sig"))
                except (OSError, ValueError) as e:
                    errors.append({"file": _shown(label, folder, path), "error": str(e)})
                    continue
                found = _File(_id(path), path, label, doc)
                if is_collection(doc):
                    collections.append(found)
                elif is_environment(doc):
                    environments.append(found)
        return collections, environments, missing, errors

    def tree(self):
        collections, environments, missing, errors = self.scan()
        names = {}
        for e in environments:
            names.setdefault(e.doc["name"], e)
        return {
            "collections": [
                {"id": c.id, "name": c.doc["info"].get("name") or c.path.stem, "file": self._label(c),
                 "items": _nodes(c.doc["item"], [])}
                for c in collections
            ],
            "postman_environments": [{"name": n, "file": self._label(e)} for n, e in names.items()],
            "missing": missing,
            "errors": errors,
        }  # fmt: skip

    def _label(self, f):
        folder = dict(self._folders())[f.folder]
        return _shown(f.folder, folder, f.path)

    def collection(self, collection_id):
        for c in self.scan()[0]:
            if c.id == collection_id:
                return c
        raise FileError("Collection non trovata: è stata spostata o cancellata?")

    def postman_environment(self, name):
        """The Postman environment called `name` (the first one found), or None."""
        return next((e.doc for e in self.scan()[1] if e.doc["name"] == name), None)

    def item(self, collection_id, path):
        """(collection file, the item at `path`): a call, not a folder."""
        c = self.collection(collection_id)
        node = _at(c.doc, path)
        if node is None or "request" not in node:
            raise FileError("La chiamata non c'è più nella collection")
        return c, node

    def save(self, collection_id, path, name, call):
        """Writes `call` back into the item at `path` of its file, if that item is still the one called `name`."""
        c = self.collection(collection_id)
        node = _at(c.doc, path)
        if node is None or "request" not in node or node.get("name") != name:
            raise Changed()
        node["request"] = request_of(call, node["request"])
        _write(c.path, c.doc)
        return c

    def import_file(self, name, doc):
        if not (is_collection(doc) or is_environment(doc)):
            raise FileError("Non è una collection né un ambiente Postman (v2.1)")
        stem = re.sub(r"[^\w .()-]+", "_", Path(str(name)).name).strip(" .") or "importato"
        if not stem.lower().endswith(".json"):
            stem += ".json"
        self._imported.mkdir(parents=True, exist_ok=True)
        path = self._imported / stem
        path.write_text(json.dumps(doc, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
        return stem

    def fingerprint(self):
        """Changes whenever a Postman file is added, removed or written."""
        seen = []
        for _, folder in self._folders():
            if folder.is_dir():
                for path in _json_files(folder):
                    try:
                        st = path.stat()
                    except OSError:
                        continue
                    seen.append((str(path), st.st_mtime_ns, st.st_size))
        return hash(tuple(seen))


def _json_files(folder):
    for root, dirs, files in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if d not in _SKIPPED_DIRS)
        for f in sorted(files):
            if f.lower().endswith(".json"):
                yield Path(root, f)


def _shown(label, folder, path):
    try:
        rel = path.relative_to(folder).as_posix()
    except ValueError:
        rel = path.name
    return f"{label} › {rel}"


def _nodes(items, at):
    out = []
    for i, node in enumerate(items):
        if not isinstance(node, dict):
            continue
        path = ".".join(map(str, [*at, i]))
        if isinstance(node.get("item"), list):
            out.append({"name": node.get("name", "?"), "path": path, "items": _nodes(node["item"], [*at, i])})
        elif "request" in node:
            request = node["request"]
            method = request.get("method", "GET") if isinstance(request, dict) else "GET"
            out.append({"name": node.get("name", "?"), "path": path, "method": method.upper()})
    return out


def parse_path(path):
    try:
        return [int(p) for p in str(path).split(".")]
    except ValueError:
        raise FileError(f"Percorso non valido: {path}") from None


def _at(doc, path):
    node = doc
    for i in parse_path(path):
        items = node.get("item") if isinstance(node, dict) else None
        if not isinstance(items, list) or not 0 <= i < len(items):
            return None
        node = items[i]
    return node if isinstance(node, dict) else None


def run_collection(doc, path, request):
    """The collection as postman-runtime runs it: the collection's and the folders' scripts, auth and variables, with
    only the call at `path`, whose request is `request`."""
    keep = ("event", "auth", "variable", "protocolProfileBehavior")
    out = {"info": doc["info"], **{k: doc[k] for k in keep if k in doc}}
    container, node = out, doc
    indices = parse_path(path)
    for i in indices[:-1]:
        node = node["item"][i]
        folder = {"name": node.get("name", "?"), **{k: node[k] for k in keep if k in node}}
        container["item"] = [folder]
        container = folder
    leaf = node["item"][indices[-1]]
    container["item"] = [{"name": leaf.get("name", "?"), **{k: leaf[k] for k in keep if k in leaf}, "request": request}]
    return out


# ---- the call, as the page's editor holds it ----


def call_of(request):
    """The editor's call from a Postman request: method, URL (query included), its query parameters (disabled ones
    too, as Postman lists them unticked), its path variables (`:name`), headers, body, auth."""
    if isinstance(request, str):
        request = {"url": request}
    url = request.get("url") or ""
    raw = url if isinstance(url, str) else url.get("raw") or _raw_of(url)
    headers = [
        {"key": str(h.get("key", "")), "value": str(h.get("value", "")), "enabled": not h.get("disabled")}
        for h in request.get("header") or [] if isinstance(h, dict)
    ]  # fmt: skip
    return {
        "method": str(request.get("method") or "GET").upper(),
        "url": raw,
        "query": _query_of(url, raw),
        "path_variables": [
            {"key": str(v.get("key", "")), "value": str(v.get("value") or "")}
            for v in (url.get("variable") or [] if isinstance(url, dict) else []) if isinstance(v, dict)
        ],
        "headers": headers,
        "body": _body_of(request.get("body") or {}),
        "auth": _auth_of(request.get("auth")),
    }


def _parse_query(raw):
    """The query of a raw URL as [(key, value)]."""
    _, mark, query = raw.partition("?")
    query = query.partition("#")[0]
    if not mark or not query:
        return []
    return [(k, v) for k, _, v in (p.partition("=") for p in query.split("&"))]


def _query_of(url, raw):
    if isinstance(url, dict) and isinstance(url.get("query"), list):
        return [
            {"key": str(q.get("key") or ""), "value": str(q.get("value") or ""), "enabled": not q.get("disabled")}
            for q in url["query"] if isinstance(q, dict)
        ]  # fmt: skip
    return [{"key": k, "value": v, "enabled": True} for k, v in _parse_query(raw)]


def _query(call, raw, old_query):
    """The query parameters to write: the editor's list when its ticked ones are the URL's query, else the URL's query
    with the editor's unticked ones after it."""
    given = [q for q in call.get("query") or [] if isinstance(q, dict)]
    parsed = _parse_query(raw)
    if [(str(q.get("key", "")), str(q.get("value", ""))) for q in given if q.get("enabled", True)] != parsed:
        given = [{"key": k, "value": v, "enabled": True} for k, v in parsed] + [
            q for q in given if not q.get("enabled", True)
        ]
    return _entries(given, old_query, {})


def _raw_of(url):
    host = url.get("host") or []
    path = url.get("path") or []
    raw = f"{url['protocol']}://" if url.get("protocol") else ""
    raw += ".".join(host) if isinstance(host, list) else host
    if url.get("port"):
        raw += f":{url['port']}"
    if path:
        raw += "/" + ("/".join(path) if isinstance(path, list) else path.lstrip("/"))
    query = [q for q in url.get("query") or [] if not q.get("disabled")]
    if query:
        raw += "?" + "&".join(f"{q.get('key', '')}={q.get('value') or ''}" for q in query)
    return raw


def _form(entries):
    return [
        {"key": str(p.get("key", "")), "value": str(p.get("value") or ""), "enabled": not p.get("disabled"),
         **({"type": "file", "src": p.get("src")} if p.get("type") == "file" else {})}
        for p in entries or [] if isinstance(p, dict)
    ]  # fmt: skip


def _body_of(body):
    mode = body.get("mode")
    out = {"mode": "none", "raw": "", "form": []}
    if mode == "raw":
        language = ((body.get("options") or {}).get("raw") or {}).get("language")
        out.update(mode="json" if language == "json" else "raw", raw=body.get("raw") or "")
    elif mode in ("urlencoded", "formdata"):
        out.update(mode=mode, form=_form(body.get(mode)))
    elif mode:
        out["mode"] = "other"
    return out


def _auth_of(auth):
    if not isinstance(auth, dict):
        return {"type": "inherit", "token": ""}
    if auth.get("type") == "noauth":
        return {"type": "noauth", "token": ""}
    if auth.get("type") == "bearer":
        bearer = auth.get("bearer") or []
        token = next((p.get("value", "") for p in bearer if isinstance(p, dict) and p.get("key") == "token"), "")
        return {"type": "bearer", "token": str(token)}
    return {"type": "other", "token": "", "name": str(auth.get("type"))}


def request_of(call, original=None, *, for_run=False):
    """The Postman request of the editor's call, over `original` (what the file holds): what the editor does not show
    (descriptions, other auth types, files of a form) stays as it is. `for_run`: the URL as postman-runtime takes it,
    an object built from the raw URL (it ignores a `raw` alone)."""
    original = original if isinstance(original, dict) else {}
    out = dict(original)
    out["method"] = str(call.get("method") or "GET").upper()
    out["header"] = _headers(call.get("headers") or [], original.get("header") or [])
    raw = str(call.get("url") or "")
    old_url = original.get("url")
    old_variables = old_url.get("variable") or [] if isinstance(old_url, dict) else []
    variables = _entries(call.get("path_variables") or [], old_variables, {})
    old_query = old_url.get("query") or [] if isinstance(old_url, dict) else []
    query = _query(call, raw, old_query)
    unticked = any(q.get("disabled") for q in query)
    if for_run or not (isinstance(old_url, dict) and (old_url.get("raw") or _raw_of(old_url)) == raw):
        as_text = isinstance(old_url, str) and not variables and not unticked and not for_run
        out["url"] = raw if as_text else url_object(raw)
    else:
        out["url"] = dict(old_url)
    if isinstance(out["url"], dict):
        for key, value in (("variable", variables), ("query", query)):
            if value:
                out["url"][key] = value
            else:
                out["url"].pop(key, None)
    _put_body(out, call.get("body") or {})
    auth = call.get("auth") or {}
    old_auth = original.get("auth") if isinstance(original.get("auth"), dict) else {}
    if auth.get("type") == "inherit":
        out.pop("auth", None)
    elif auth.get("type") == "noauth":
        out["auth"] = old_auth if old_auth.get("type") == "noauth" else {"type": "noauth"}
    elif auth.get("type") == "bearer":
        token = {"key": "token", "value": str(auth.get("token") or ""), "type": "string"}
        if old_auth.get("type") == "bearer":
            out["auth"] = {**old_auth, "bearer": _entries([token], old_auth.get("bearer") or [], {"type": "string"})}
        else:
            out["auth"] = {"type": "bearer", "bearer": [token]}
    return out


def _headers(headers, original):
    return _entries(headers, original, {})


def _entries(entries, original, new):
    """The editor's key-value entries over the file's (headers, form fields): what the editor does not show of an
    entry (type, description) stays; a new entry gets `new`."""
    old = [o for o in original if isinstance(o, dict)]
    out = []
    for i, e in enumerate(entries):
        key = str(e.get("key", ""))
        base = old[i] if i < len(old) and old[i].get("key") == key else next(
            (o for o in old if o.get("key") == key), new)
        entry = {**base, "key": key}
        if e.get("type") == "file":
            entry.update(type="file", src=e.get("src"))
            entry.pop("value", None)
        elif not (base.get("value") is None and "value" in base and str(e.get("value") or "") == ""):
            entry["value"] = str(e.get("value", ""))
        if e.get("enabled", True):
            entry.pop("disabled", None)
        else:
            entry["disabled"] = True
        out.append(entry)
    return out


def _put_body(out, body):
    mode = body.get("mode", "none")
    old = out.get("body") if isinstance(out.get("body"), dict) else {}
    if mode == "none":
        out.pop("body", None)
    elif mode in ("raw", "json"):
        language = ((old.get("options") or {}).get("raw") or {}).get("language")
        same = old.get("mode") == "raw" and (language == "json") == (mode == "json")
        new = {**old} if same else {}
        new.update(mode="raw", raw=str(body.get("raw") or ""))
        if not same:
            options = dict(old.get("options") or {})
            options["raw"] = {**(options.get("raw") or {}), "language": "json" if mode == "json" else "text"}
            new["options"] = options
        out["body"] = new
    elif mode in ("urlencoded", "formdata"):
        kept = old if old.get("mode") == mode else {}
        entries = _entries(body.get("form") or [], kept.get(mode) or [], {"type": "text"})
        out["body"] = {**kept, "mode": mode, mode: entries}


_URL = re.compile(r"^(?:(?P<protocol>[a-zA-Z][a-zA-Z0-9+.-]*)://)?(?P<host>[^/?#:]*(?:\{\{[^}]*\}\}[^/?#:]*)*)"
                  r"(?::(?P<port>\d+|\{\{[^}]*\}\}))?(?P<path>/[^?#]*)?(?:\?(?P<query>[^#]*))?")  # fmt: skip


def url_object(raw):
    """A URL as Postman writes it in a collection."""
    m = _URL.match(raw)
    out = {"raw": raw}
    if not m:
        return out
    if m["protocol"]:
        out["protocol"] = m["protocol"]
    host = m["host"]
    if host:
        out["host"] = [host] if "{{" in host else host.split(".")
    if m["port"]:
        out["port"] = m["port"]
    if m["path"]:
        out["path"] = m["path"].lstrip("/").split("/")
    if m["query"] is not None and m["query"] != "":
        out["query"] = [{"key": k, "value": v or None} for k, _, v in (p.partition("=") for p in m["query"].split("&"))]
    return out


def _write(path, doc):
    """`doc` into `path` with the file's own indentation, line ends and BOM."""
    raw = path.read_bytes()
    bom = raw.startswith(b"\xef\xbb\xbf")
    before = raw.decode("utf-8-sig")
    second = before.split("\n", 2)[1] if before.count("\n") >= 1 else ""
    indent = "\t" if second.startswith("\t") else (len(second) - len(second.lstrip(" "))) or 2
    text = json.dumps(doc, ensure_ascii=False, indent=indent)
    if before.endswith("\n"):
        text += "\n"
    if "\r\n" in before:
        text = text.replace("\n", "\r\n")
    tmp = path.with_name(path.name + ".tim-desk.tmp")
    tmp.write_bytes((b"\xef\xbb\xbf" if bom else b"") + text.encode("utf-8"))
    os.replace(tmp, path)
