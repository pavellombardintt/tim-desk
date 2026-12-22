"""Calls: the calls the user prepares and sends from the page, as in Postman, from the collections of their folders.

Invia is the user's own action: the call leaves through the user lane, with no guard and no confirmations, green
included. Before it leaves, the Postman environment's variables are the file's under the current values the Desk
keeps (never written in the files), and a Desk secret with the same name as a variable (as is, or as Importa da Postman
names it: "Mailbot Client Secret" is MAILBOT_CLIENT_SECRET), in the environment of the destination host, fills it.
What the scripts change in the Postman environment becomes its current values. The transaction id that left becomes
the transaction under review; each send is an Activity row and an entry of the call history, shown with the masks."""

import base64
import copy
import json
import re
from urllib.parse import urlsplit

from tim_desk import secrets_file
from tim_desk.configuration import environment_of
from tim_desk.desk_secrets import SecretError
from tim_desk.postman_files import FileError, call_of, request_of, run_collection
from tim_desk.activity import CALLS, DESK
from tim_desk.messages import msg

REQUEST_TIMEOUT = 90_000  # ms, as the agent lane
BODY_KEPT = 1024 * 1024
CURRENT_VALUES = "call_values"  # in secrets.json: {Postman postman_environment: {variable: current value}}
_VARIABLE = re.compile(r"\{\{([^{}]+)\}\}")
# A variable whose value is hidden on the page, as Importa da Postman picks its secret fields.
SECRET_LIKE = re.compile(r"secret|password|pwd|token|api[-_ ]?key|assertion|jwt|authorization|cookie", re.IGNORECASE)
_SENSITIVE_HEADERS = {"authorization", "proxy-authorization", "cookie", "set-cookie", "x-api-key"}
_TRANSACTION_HEADERS = {"transactionid", "xtransactionid"}
# Shorter values are not hidden by value: flags and numbers ("true", "3600") would vanish from every body.
_HIDDEN_FROM = 8


def secret_name(variable):
    """The Desk secret a Postman variable is saved as by Importa da Postman."""
    name = re.sub(r"_+", "_", re.sub(r"[^A-Z0-9_.-]+", "_", variable.upper()))
    return re.sub(r"^_|_$", "", name)[:64]


def _resolve(text, scope, depth=5):
    for _ in range(depth):
        new = _VARIABLE.sub(lambda m: str(scope[m[1]]) if m[1] in scope else m[0], text)
        if new == text:
            break
        text = new
    return text


def _host(url):
    try:
        return urlsplit(url if "://" in url else f"http://{url}").hostname
    except ValueError:
        return None


def _hide_header(name, value):
    if name.lower() not in _SENSITIVE_HEADERS:
        return value
    scheme, space, _ = value.partition(" ")
    return f"{scheme} ***" if space else "***"


def _text(data):
    """`data` as text, or None if it is not UTF-8; a cut at 1 MB may have split the last character."""
    for trim in range(4):
        try:
            return data[: len(data) - trim].decode("utf-8")
        except UnicodeDecodeError:
            continue
    return None


def _response(r):
    if not r:
        return None
    raw = base64.b64decode(r.get("body") or "")
    kept = raw[:BODY_KEPT]
    text = _text(kept)
    return {
        "status": r.get("status"), "reason": r.get("reason"), "headers": r.get("headers") or [],
        "body": text if text is not None else base64.b64encode(kept).decode(), "binary": text is None,
        "size": len(raw), "cut": len(raw) > BODY_KEPT, "time": r.get("time"),
    }  # fmt: skip


def _transaction(sent):
    for name, value in (sent or {}).get("headers") or []:
        if re.sub(r"[-_]", "", name.lower()) in _TRANSACTION_HEADERS and value.strip():
            return value.strip()
    return None


def _hide(data, hidden):
    """`data` with each value of `hidden` ([name, value], the longest first) as {{name}} inside its strings."""
    if isinstance(data, str):
        for name, value in hidden:
            data = data.replace(value, "{{" + name + "}}")
        return data
    if isinstance(data, list):
        return [_hide(v, hidden) for v in data]
    if isinstance(data, dict):
        return {k: _hide(v, hidden) for k, v in data.items()}
    return data


def _collection_variables(doc):
    return {
        v["key"]: "" if v.get("value") is None else str(v["value"])
        for v in doc.get("variable") or [] if isinstance(v, dict) and v.get("key") and not v.get("disabled")
    }  # fmt: skip


class Calls:
    def __init__(
        self, *, files, configuration, desk_secrets, runtime, proxy, history, under_review, activity, clock,
        secrets_dir,
    ):  # fmt: skip
        self._files = files
        self._configuration = configuration
        self._secrets = desk_secrets
        self._runtime = runtime
        self._proxy = proxy
        self._history = history
        self._under_review = under_review
        self._activity = activity
        self._clock = clock
        self._dir = secrets_dir

    # ---- the files ----

    def tree(self):
        return self._files.tree()

    def item(self, collection_id, path):
        c, node = self._files.item(collection_id, path)
        return {"collection": c.id, "path": path, "name": node.get("name"), "call": call_of(node["request"])}

    def save(self, collection_id, path, name, call):
        c = self._files.save(collection_id, path, name, call)
        self._activity.add(DESK, msg("calls_saved", name=name, file=c.path.name))

    def import_file(self, name, doc):
        saved = self._files.import_file(name, doc)
        self._activity.add(DESK, msg("calls_file_imported", file=saved))
        return saved

    # ---- the Postman environments' variables ----

    def _current(self):
        return secrets_file.load(self._dir).get(CURRENT_VALUES, {})

    def _save_current(self, current):
        data = secrets_file.load(self._dir)
        data[CURRENT_VALUES] = current
        secrets_file.save(self._dir, data)

    def _variables(self, postman_environment):
        """The Postman environment's variables (file values, current values), and those of type secret."""
        if not postman_environment:
            return {}, {}, set()
        doc = self._files.postman_environment(postman_environment)
        if doc is None:
            raise FileError("calls_env_not_found", name=postman_environment)
        values = [v for v in doc["values"] if isinstance(v, dict) and v.get("key") and v.get("enabled", True)]
        initial = {v["key"]: "" if v.get("value") is None else str(v["value"]) for v in values}
        typed = {v["key"] for v in values if v.get("type") == "secret"}
        return initial, self._current().get(postman_environment, {}), typed

    def variables(self, postman_environment, reveal=False):
        initial, current, typed = self._variables(postman_environment)
        rows = []
        for key in dict.fromkeys([*initial, *current]):
            hidden = not reveal and (key in typed or SECRET_LIKE.search(key) is not None)
            shown = {
                k: v if v is None or not hidden or not v else "***"
                for k, v in (("initial", initial.get(key)), ("current", current.get(key)))
            }  # fmt: skip
            if not reveal:
                shown = {k: v and self._secrets.mask(v) for k, v in shown.items()}
            rows.append({"key": key, **shown, "hidden": hidden, "desk_secret": self._desk_secret(key)})
        return rows

    def set_current(self, postman_environment, key, value):
        self._variables(postman_environment)
        current = self._current()
        current.setdefault(postman_environment, {})[key] = str(value)
        self._save_current(current)

    def reset_current(self, postman_environment):
        current = self._current()
        if current.pop(postman_environment, None) is not None:
            self._save_current(current)
            self._activity.add(DESK, msg("calls_values_reset", name=postman_environment))

    def _desk_secret(self, variable):
        """The name of the Desk secret that fills `variable`, if one with a value exists."""
        names = {s["name"] for s in self._secrets.list() if any(v["set"] for v in s["values"])}
        return next((n for n in (variable, secret_name(variable)) if n in names), None)

    def _secret_for(self, variable, destination):
        """(secret name, value) of the Desk secret that fills `variable` in `destination`, or None."""
        for name in dict.fromkeys((variable, secret_name(variable))):
            try:
                return name, self._secrets.reveal(name, destination)
            except SecretError:
                continue
        return None

    # ---- sending ----

    def destination(self, collection_id, path, postman_environment, call):
        """Where the call goes: its URL resolved with the variables, its host and the host's environment."""
        doc = self._files.item(collection_id, path)[0].doc if collection_id else {}
        initial, current, _ = self._variables(postman_environment)
        url = _resolve(str(call.get("url") or ""), {**_collection_variables(doc), **initial, **current})
        host = _host(url)
        shared = self._configuration.read()["shared"]
        return {"url": url, "host": host, "destination": environment_of(host, shared) if host else None}

    async def send(self, collection_id, path, postman_environment, call):
        c, node = self._files.item(collection_id, path)
        initial, current, typed = self._variables(postman_environment)
        given = {**initial, **current}
        where = self.destination(collection_id, path, postman_environment, call)
        collection = run_collection(c.doc, path, request_of(call, node["request"], for_run=True))
        filled = {}
        if where["destination"]:
            for variable in dict.fromkeys([*given, *_VARIABLE.findall(json.dumps(collection, ensure_ascii=False))]):
                if found := self._secret_for(variable, where["destination"]):
                    filled[variable] = found
                    self._secrets.mark_used(found[0], where["destination"])
        given |= {variable: value for variable, (_, value) in filled.items()}
        started = self._clock.now()
        result = await self._runtime.run(
            collection=collection,
            environment={
                "name": postman_environment or "", "values": [{"key": k, "value": v} for k, v in given.items()]
            },  # fmt: skip
            proxy=self._proxy,
            timeout=REQUEST_TIMEOUT,
        )
        after = {k: "" if v is None else str(v) for k, v in (result.get("environment") or {}).items()}
        changed = [{"key": k, "before": given.get(k), "after": v} for k, v in after.items() if given.get(k) != v]
        if postman_environment and changed:
            current_values = self._current()
            current_values.setdefault(postman_environment, {}).update({c["key"]: c["after"] for c in changed})
            self._save_current(current_values)
        response = _response(result.get("response"))
        sent = result.get("request")
        transaction = _transaction(sent)
        hidden = [
            [k, v] for k, v in {**given, **after}.items()
            if v and k not in filled and (k in typed or SECRET_LIKE.search(k))
        ]  # fmt: skip
        entry = self._history.add({
            "at": started, "collection": {"id": c.id, "name": c.doc["info"].get("name") or c.path.stem},
            "item": {"path": path, "name": node.get("name")}, "postman_environment": postman_environment,
            "destination": where["destination"], "call": call, "sent": sent, "response": response,
            "duration": response["time"] / 1000 if response and response.get("time") is not None
                        else self._clock.now() - started,
            "console": result.get("console") or [], "changed": changed,
            "filled": [{"variable": v, "secret": name} for v, (name, _) in filled.items()],
            "transaction": transaction, "error": result.get("error"), "_hidden": hidden,
        })  # fmt: skip
        # Only a call that got an answer surely left: a refused connection has a transaction id that reached nobody.
        if transaction and response:
            self._under_review.set(transaction, environment=where["destination"], at=started, call=entry["id"])
        shown = self.shown(entry)
        self._record(shown)
        return shown

    def _record(self, entry):
        sent, response = entry["sent"] or {}, entry["response"] or {}
        params = {
            "method": sent.get("method", entry["call"].get("method")),
            "url": sent.get("url", "?"),
            "status": response.get("status") or msg("calls_sent_error_status"),
            "duration": msg("fmt_seconds", seconds=entry["duration"]),
        }
        tx, error = entry["transaction"], entry["error"]
        if tx and error:
            message = msg("calls_sent_tx_error", **params, transaction=tx, error=error)
        elif tx:
            message = msg("calls_sent_tx", **params, transaction=tx)
        elif error:
            message = msg("calls_sent_error", **params, error=error)
        else:
            message = msg("calls_sent", **params)
        self._activity.add(
            CALLS, message, call=entry["id"], status=response.get("status"),
            postman_environment=entry["postman_environment"], destination=entry["destination"],
            transaction=entry["transaction"],
        )  # fmt: skip

    # ---- the call history ----

    def history(self, transaction="", path="", status=""):
        out = []
        for s in self._history.list():
            if transaction and transaction.lower() not in (s["transaction"] or "").lower():
                continue
            if path and path.lower() not in (urlsplit(s["url"] or "").path or "").lower():
                continue
            if status and not _status_matches(s["status"], status):
                continue
            out.append(s)
        return [self._mask_summary(s) for s in out]

    def _mask_summary(self, s):
        shown = {k: v for k, v in s.items() if k != "_hidden"}
        shown["url"] = s["url"] and _hide(self._secrets.mask(s["url"]), _hidden(s))
        return shown

    def entry(self, entry_id, reveal=False):
        entry = self._history.get(entry_id)
        if reveal:
            return {k: v for k, v in entry.items() if k != "_hidden"}
        return self.shown(entry)

    def shown(self, entry):
        """The entry with the masks: Desk secrets by value, sensitive keys and headers, and the values of the secret
        variables of the send (tokens written by the scripts included) as {{their name}}."""
        out = copy.deepcopy({k: v for k, v in entry.items() if k != "_hidden"})
        for part in (out.get("sent"), out.get("response")):
            if part:
                part["headers"] = [[k, _hide_header(k, v)] for k, v in part.get("headers") or []]
        return _hide(json.loads(self._secrets.mask(json.dumps(out, ensure_ascii=False))), _hidden(entry))


def _hidden(entry):
    """The values of the secret variables of a send, long enough to be hidden, the longest first."""
    pairs = [p for p in entry.get("_hidden") or [] if len(p[1]) >= _HIDDEN_FROM]
    return sorted(pairs, key=lambda p: len(p[1]), reverse=True)


def _status_matches(status, wanted):
    wanted = wanted.strip().lower()
    if wanted in ("errore", "error"):
        return status is None
    if status is None:
        return False
    if len(wanted) == 3 and wanted.endswith("xx"):
        return str(status)[0] == wanted[0]
    return str(status) == wanted
