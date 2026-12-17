"""Desk secrets: values the Desk uses on the user's or the agent's behalf. A secret has one value per environment;
network secrets have one value, outside environments. Values leave the Desk only through `reveal`, which only the
page (8479) calls."""

import re
from dataclasses import dataclass

from tim_desk import secrets_file
from tim_desk.configuration import ENVIRONMENTS

_NETWORK = "rete"  # the slot of a network secret's one value, never an environment name
_NAME = re.compile(r"[A-Za-z0-9_.-]{1,64}")


def per_environment(environment):
    """" per collaudo" in the page's sentences; nothing for a network secret."""
    return f" per {environment}" if environment else ""


@dataclass(frozen=True)
class _Known:
    purpose: str
    environments: tuple  # empty for a network secret


# The secrets the Desk itself needs: every one is mandatory.
KNOWN = {
    "PSK_1_LIVELLO": _Known("PSK del 1° livello", ()),
    "PASSWORD_2_LIVELLO": _Known("Password del 2° livello", ()),
    "KIBANA_API_KEY": _Known("API key di Kibana evo", ("collaudo",)),
    "PASSWORD_TIM": _Known("Password TIM, con la matricola, per Kibana green", ("produzione",)),
}


class SecretError(ValueError):
    pass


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
            "purpose": known.purpose if known else record.get("purpose", ""),
            "network": bool(known and not known.environments),
            "mandatory": known is not None,
            "values": out,
        }

    def missing(self):
        return [
            f"Segreto {s['name']}{per_environment(v['environment'])}"
            for s in self.list()
            for v in s["values"]
            if v["missing"]
        ]

    def set(self, name, environment, value, purpose=None):
        """Sets or replaces one value; returns "impostato" or "cambiato"."""
        if not isinstance(value, str) or not value:
            raise SecretError("Il valore è vuoto")
        stored = self._stored()
        record = stored.get(name)
        if record is None and name not in KNOWN:
            if not _NAME.fullmatch(name):
                raise SecretError("Il nome può avere solo lettere, cifre, '_', '-' e '.'")
            if not isinstance(purpose, str) or not purpose.strip():
                raise SecretError("Scrivi a cosa serve il segreto")
        record = stored.setdefault(name, {"values": {}})
        slot = self._slot(name, environment)
        if name not in KNOWN and isinstance(purpose, str) and purpose.strip():
            record["purpose"] = purpose.strip()
        changed = slot in record["values"]
        record["values"][slot] = {"value": value, "set_at": self._clock.now()}
        self._save(stored)
        return "cambiato" if changed else "impostato"

    def delete(self, name, environment):
        stored = self._stored()
        record = stored.get(name, {"values": {}})
        if record["values"].pop(self._slot(name, environment), None) is None:
            raise SecretError(f"{name} non ha un valore{per_environment(environment)}")
        if not record["values"] and name not in KNOWN:
            del stored[name]
        self._save(stored)

    def reveal(self, name, environment):
        v = self._stored().get(name, {}).get("values", {}).get(self._slot(name, environment))
        if v is None:
            raise SecretError(f"{name} non ha un valore{per_environment(environment)}")
        return v["value"]

    def mark_used(self, name, environment):
        self._mark(name, environment, "last_used")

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
                raise SecretError(f"{name} è un segreto di rete: non ha ambienti")
            raise SecretError(f"{name} ha un valore solo per: {', '.join(allowed)}")
        return environment or _NETWORK


def _slots(name):
    """The environments a secret has a value for: (None,) for a network secret."""
    known = KNOWN.get(name)
    return (known.environments or (None,)) if known else ENVIRONMENTS
