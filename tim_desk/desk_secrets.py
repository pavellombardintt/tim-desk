"""Desk secrets: values the Desk uses on the user's or the agent's behalf. A secret has one value per environment;
network secrets have one value, outside environments. Values leave the Desk only through `reveal`: towards the page
(8479), and filled in for a {{secret:NAME}} or as the Kibana credential in an agent lane request on its way out.
Whatever goes back to the agent or into the Activity passes `mask`."""

import base64
import functools
import json
import re
from dataclasses import dataclass
from urllib.parse import quote, quote_plus

from tim_desk import secrets_file
from tim_desk.configuration import ENVIRONMENTS
from tim_desk.messages import CodedError, msg

_NETWORK = "rete"  # the slot of a network secret's one value, never an environment name
_NAME = re.compile(r"[A-Za-z0-9_.-]{1,64}")
# {{secret:NAME}} as the agent writes it, also percent-encoded as a URL or a form body carries it.
_PLACEHOLDER = re.compile(rb"(\{\{|%7B%7B)secret(?::|%3A)([A-Za-z0-9_.-]{1,64})(?:\}\}|%7D%7D)", re.IGNORECASE)


def placeholders(*parts):
    """The names of the {{secret:NAME}} in `parts` (bytes), in order, once each."""
    return list(dict.fromkeys(m.group(2).decode() for part in parts for m in _PLACEHOLDER.finditer(part)))


def fill(data, values, *, encoded=False):
    """`data` (bytes) with each {{secret:NAME}} replaced by `values[NAME]`: percent-encoded where the placeholder was,
    or everywhere with `encoded` (a URL)."""

    def value(m):
        v = values[m.group(2).decode()]
        return quote(v, safe="").encode() if encoded or m.group(1).startswith(b"%") else v.encode()

    return _PLACEHOLDER.sub(value, data)


# As v1's kib.ps1: the value under one of these keys, in any JSON shape (escaped or not) or in a form body, unless it
# is already a placeholder.
_BY_KEY = re.compile(
    rb"((?:client_secret|subject_token|access_token|refresh_token|id_token|password|consumerSecret|assertion)"
    rb"(?:\\*\"\s*:\s*\\*\"|=))(?!\{\{secret:[A-Za-z0-9_.-]{1,64}\}\})[^\"\\&\s]+",
    re.IGNORECASE,
)


_HEX = re.compile(rb"%([0-9A-Fa-f]{2})")


def _upper_hex(shape):
    return _HEX.sub(lambda m: m.group().upper(), shape)


@functools.lru_cache(maxsize=4)
def _by_value(pairs):
    """For ((value, name), …): one pattern of every value as it may appear (as is, percent-encoded with either case
    of hex, inside a JSON string), the longest first, and the name of each by its shape with upper-case hex."""
    names = {}
    for value, name in pairs:
        for shape in (value, quote(value, safe=""), quote_plus(value, safe=""), json.dumps(value)[1:-1]):
            names.setdefault(_upper_hex(shape.encode()), name)
    shapes = (_HEX.sub(rb"%(?i:\1)", re.escape(v)) for v in sorted(names, key=len, reverse=True))
    return re.compile(b"|".join(shapes)), names


@dataclass(frozen=True)
class _Known:
    purpose_code: str
    environments: tuple  # empty for a network secret


# The secrets the Desk itself needs: each is missing until set. Only the network secrets are mandatory for the guided
# setup; the Kibana ones can be skipped there.
KNOWN = {
    "PSK_1_LIVELLO": _Known("secret_purpose.PSK_1_LIVELLO", ()),
    "PASSWORD_2_LIVELLO": _Known("secret_purpose.PASSWORD_2_LIVELLO", ()),
    "KIBANA_API_KEY": _Known("secret_purpose.KIBANA_API_KEY", ("collaudo",)),
    "PASSWORD_TIM": _Known("secret_purpose.PASSWORD_TIM", ("produzione",)),
}


class SecretError(CodedError, ValueError):
    pass


# The Desk secret that is the Kibana credential of each environment: an API key on collaudo, the TIM password with
# the matricola (Basic) on produzione.
KIBANA = {"collaudo": "KIBANA_API_KEY", "produzione": "PASSWORD_TIM"}


def secret_activity_message(verb, name, environment):
    """Coded Activity message for setting, changing or deleting a secret."""
    code = f"secret_{verb}_env" if environment else f"secret_{verb}"
    return msg(code, name=name, environment=environment) if environment else msg(code, name=name)


class DeskSecrets:
    def __init__(self, secrets_dir, clock):
        self._dir = secrets_dir
        self._clock = clock

    def _stored(self):
        return secrets_file.load(self._dir).get("desk_secrets", {})

    def _save(self, stored):
        # Read again first: the same file holds the page key too.
        data = secrets_file.load(self._dir)
        data["desk_secrets"] = stored
        secrets_file.save(self._dir, data)

    def list(self):
        stored = self._stored()
        names = list(KNOWN) + sorted(n for n in stored if n not in KNOWN)
        return [self._describe(name, stored.get(name, {})) for name in names]

    def _describe(self, name, record):
        known = KNOWN.get(name)
        values = record.get("values", {})
        out = []
        for environment in _slots(name):
            v = values.get(environment or _NETWORK)
            out.append({
                "environment": environment,
                "set": v is not None,
                "missing": known is not None and v is None,
                "set_at": v and v["set_at"],
                "last_used": v and v.get("last_used"),
                "last_rejected": v and v.get("last_rejected"),
            })  # fmt: skip
        return {
            "name": name,
            "purpose": msg(known.purpose_code) if known else record.get("purpose", ""),
            "network": bool(known and not known.environments),
            "mandatory": known is not None,
            "values": out,
        }

    def set(self, name, environment, value, purpose=None):
        """Sets or replaces one value; returns "set" or "changed"."""
        if not isinstance(value, str) or not value:
            raise SecretError("secret_empty_value")
        stored = self._stored()
        record = stored.get(name)
        if record is None and name not in KNOWN:
            if not _NAME.fullmatch(name):
                raise SecretError("secret_invalid_name")
            if not isinstance(purpose, str) or not purpose.strip():
                raise SecretError("secret_missing_purpose")
        record = stored.setdefault(name, {"values": {}})
        slot = self._slot(name, environment)
        if name not in KNOWN and isinstance(purpose, str) and purpose.strip():
            record["purpose"] = purpose.strip()
        changed = slot in record["values"]
        record["values"][slot] = {"value": value, "set_at": self._clock.now()}
        self._save(stored)
        return "changed" if changed else "set"

    def delete(self, name, environment):
        stored = self._stored()
        record = stored.get(name, {"values": {}})
        if record["values"].pop(self._slot(name, environment), None) is None:
            raise _no_value(name, environment)
        if not record["values"] and name not in KNOWN:
            del stored[name]
        self._save(stored)

    def reveal(self, name, environment):
        v = self._stored().get(name, {}).get("values", {}).get(self._slot(name, environment))
        if v is None:
            raise _no_value(name, environment)
        return v["value"]

    def mark_used(self, name, environment):
        self._mark(name, environment, "last_used")

    def mask(self, data):
        """`data` (bytes or str) as it may leave towards the agent or the Activity: every value of a saved secret, in
        any environment, as {{secret:NAME}}, and every value under a sensitive key as ***."""
        if isinstance(data, str):
            return self.mask(data.encode()).decode(errors="replace")
        stored = self._stored()
        pairs = tuple(sorted((v["value"], n) for n, record in stored.items() for v in record["values"].values()))
        if pairs:
            pattern, names = _by_value(pairs)
            data = pattern.sub(lambda m: b"{{secret:" + names[_upper_hex(m.group())].encode() + b"}}", data)
        return _BY_KEY.sub(rb"\1***", data)

    def kibana_authorization(self, environment, matricola):
        """The `Authorization` the Kibana of `environment` takes from the Desk, with the secret it comes from."""
        name = KIBANA[environment]
        secret = self.reveal(name, environment)
        if environment == "collaudo":
            return name, f"ApiKey {secret}"
        if not matricola:
            raise SecretError("secret_kibana_needs_matricola")
        return name, "Basic " + base64.b64encode(f"{matricola}:{secret}".encode()).decode()

    def mark_rejected(self, name, environment):
        self._mark(name, environment, "last_rejected")

    def _mark(self, name, environment, what):
        stored = self._stored()
        v = stored.get(name, {}).get("values", {}).get(self._slot(name, environment))
        if v is not None:
            v[what] = self._clock.now()
            self._save(stored)

    @staticmethod
    def _slot(name, environment):
        allowed = _slots(name)
        if environment not in allowed:
            if allowed == (None,):
                raise SecretError("secret_network_no_env", name=name)
            raise SecretError("secret_allowed_envs", name=name, environments=", ".join(allowed))
        return environment or _NETWORK


def _no_value(name, environment):
    if environment:
        return SecretError("secret_no_value_env", name=name, environment=environment)
    return SecretError("secret_no_value", name=name)


def _slots(name):
    """The environments a secret has a value for: (None,) for a network secret."""
    known = KNOWN.get(name)
    return (known.environments or (None,)) if known else ENVIRONMENTS
