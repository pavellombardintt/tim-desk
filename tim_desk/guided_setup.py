"""The guided setup ("configurazione guidata"): on a first start the page walks the user through what the Desk needs,
one step at a time, with a check wherever one can be made, and ends on Collegamento with both levels up. The page
saves each step's data through the configuration and the Desk secrets as Configurazione does; this module says which
steps are done, runs the checks and the logins of the two levels, and sets the "completed" mark."""

import base64
from dataclasses import dataclass

import httpx

from tim_desk.configuration import FIELDS
from tim_desk.connection import LEVEL_LABELS, PASSWORD, PSK, StepError
from tim_desk.desk_secrets import SecretError
from tim_desk.levels import LevelFailed
from tim_desk.registro import DESK

KIBANA_TIMEOUT = 15
DONE, TODO, REDO = "done", "todo", "redo"


@dataclass(frozen=True)
class _Step:
    name: str
    label: str
    mandatory: bool = False
    skippable: bool = False


STEPS = [
    _Step("benvenuto", "Benvenuto"),
    _Step("condivisa", "Configurazione condivisa", mandatory=True),
    _Step("matricola", "Matricola", mandatory=True),
    _Step("psk", "PSK del 1° livello", mandatory=True),
    _Step("level1", "1° livello", mandatory=True),
    _Step("level2", "2° livello", mandatory=True),
    _Step("gcloud", "gcloud", skippable=True),
    _Step("kibana_collaudo", "Kibana collaudo", skippable=True),
    _Step("kibana_produzione", "Kibana produzione", skippable=True),
    _Step("client", "Client", skippable=True),
    _Step("riepilogo", "Riepilogo"),
]
# The Desk secret each Kibana step tests, per environment.
KIBANA = {"collaudo": "KIBANA_API_KEY", "produzione": "PASSWORD_TIM"}
_MATRICOLA = next(f for f in FIELDS if f.path == ("personal", "matricola"))
# Not asked in the shared configuration step: the 2nd level step reads it from the server and asks to confirm it.
_PINS = next(f for f in FIELDS if f.path == ("shared", "level2", "pins"))


class GuidedSetup:
    def __init__(self, *, connection, configuration, desk_secrets, registro, clock, upstreams):
        self._connection = connection
        self._configuration = configuration
        self._secrets = desk_secrets
        self._registro = registro
        self._clock = clock
        self._upstreams = upstreams
        self._free = {}  # level -> what its free check passed for (the gateway, the server)
        self._server_pin = None  # the pin of the 2nd level server's certificate, seen by its free check

    def complete(self):
        """Vai al Collegamento, on the summary: sets the "completed" mark. The levels stay up."""
        states = self._states()
        left = [s.label for s in STEPS if s.mandatory and states[s.name] != DONE]
        if left:
            raise StepError("La configurazione guidata non è finita: manca " + ", ".join(left))
        self._configuration.mark_guided_setup_completed(self._clock.now())
        self._registro.add(DESK, "Configurazione guidata completata")

    # ---- the levels: a free check first, then the OTP; a rejection stays on the step ----

    async def check(self, level):
        """Returns the error to show, or None once the level may ask its OTP."""
        _known_level(level)
        self._free.pop(level, None)
        if level == "level2":
            self._server_pin = None
        try:
            pin = await self._connection.free_check(level)
        except LevelFailed as e:
            self._registro.add(DESK, f"Configurazione guidata: verifica del {LEVEL_LABELS[level]} non riuscita: {e}")
            return f"Verifica del {LEVEL_LABELS[level]} non riuscita: {e}"
        self._free[level] = self._free_target(level)
        if level == "level2":
            self._server_pin = pin
        return None

    async def login(self, level, given):
        """Returns the error to show (a rejection: the step asks a new OTP), or None once the level is up."""
        _known_level(level)
        if self._connection.checked(level):
            return None
        if self._free.get(level) != self._free_target(level):
            raise StepError(f"Prima la verifica gratuita del {LEVEL_LABELS[level]}: premi Continua")
        if level == "level2" and not self._pin_trusted():
            raise StepError("Prima conferma il certificato del server del 2° livello")
        return await self._connection.level_login(level, given)

    def _pin_trusted(self):
        return self._server_pin is None or self._server_pin in self._configuration.read()["shared"]["level2"]["pins"]

    # ---- Kibana: a light call with the environment's secret, made by the Desk itself ----

    async def kibana(self, environment):
        """Calls Kibana's status with the environment's secret: a pass marks its last use, a 401 its last rejection.
        Returns the error to show, or None."""
        if environment not in KIBANA:
            raise StepError(f"Nessun Kibana per {environment!r}")
        doc = self._configuration.read()
        host, name = doc["shared"]["environments"][environment]["kibana"], KIBANA[environment]
        if not host:
            raise StepError(f"Scrivi l'host di Kibana {environment}")
        try:
            secret = self._secrets.reveal(name, environment)
        except SecretError as e:
            raise StepError(str(e)) from None
        if environment == "collaudo":
            authorization = f"ApiKey {secret}"
        elif doc["personal"]["matricola"]:
            authorization = "Basic " + base64.b64encode(f"{doc['personal']['matricola']}:{secret}".encode()).decode()
        else:
            raise StepError("Kibana produzione vuole la matricola: impostala prima")
        base = host if "://" in host else f"https://{host}"
        try:
            async with httpx.AsyncClient(transport=self._upstreams, timeout=KIBANA_TIMEOUT) as client:
                r = await client.get(base.rstrip("/") + "/api/status", headers={"Authorization": authorization})
        except httpx.HTTPError as e:
            error = f"Kibana {environment}: non raggiungibile: {e or type(e).__name__}"
            self._registro.add(DESK, error)
            return error
        if r.status_code == 401:
            self._secrets.mark_rejected(name, environment)
            self._registro.add(DESK, f"Kibana {environment}: {name} rifiutato")
            return f"Kibana {environment} ha rifiutato {name} (401)"
        if not r.is_success:
            self._registro.add(DESK, f"Kibana {environment}: chiamata di prova con risposta {r.status_code}")
            return f"Kibana {environment} ha risposto {r.status_code}"
        self._secrets.mark_used(name, environment)
        self._registro.add(DESK, f"Kibana {environment}: chiamata di prova riuscita")
        return None

    def _free_target(self, level):
        shared = self._configuration.read()["shared"]
        return shared["level1"]["gateway"] if level == "level1" else shared["level2"]["server"]

    def status(self):
        states = self._states()
        completed = self._configuration.guided_setup_completed()
        missing = self.missing()
        resume = next((s.name for s in STEPS[1:-1] if states[s.name] != DONE), "riepilogo")
        if resume == "condivisa":
            resume = "benvenuto"
        return {
            "open": completed is None or bool(missing),
            "completed": completed,
            "resume": resume,
            "missing": missing,
            "steps": [
                {"name": s.name, "label": s.label, "mandatory": s.mandatory, "skippable": s.skippable,
                 "state": states[s.name], **self._level_details(s.name)}
                for s in STEPS
            ],  # fmt: skip
        }

    def _level_details(self, name):
        if name not in LEVEL_LABELS:
            return {}
        details = {"free_check": self._free.get(name) == self._free_target(name)}
        if name == "level2":
            details.update(
                server_pin=self._server_pin,
                pin_trusted=self._pin_trusted(),
                saved_pins=self._configuration.read()["shared"]["level2"]["pins"],
            )
        return details

    def missing(self):
        """The mandatory data: with the mark set, the guided setup opens again while any of it is missing."""
        doc = self._configuration.read()
        missing = self._configuration.missing()
        if not doc["personal"]["matricola"]:
            missing.append(_MATRICOLA.name)
        return missing + [f"Segreto {name}" for name in (PSK, PASSWORD) if not self._value(name, None)]

    def _states(self):
        doc = self._configuration.read()
        states = {
            "condivisa": not [m for m in self._configuration.missing() if m != _PINS.name],
            "matricola": bool(doc["personal"]["matricola"]),
            "psk": self._value(PSK, None) is not None,
            "gcloud": self._connection.is_up("gcloud"),
            **{f"kibana_{e}": bool(doc["shared"]["environments"][e]["kibana"]) and self._kibana_checked(e)
               for e in KIBANA},
            # What desk-clients.ps1 needs for git and kube; the browsers and Postman need nothing of the Desk.
            "client": any(doc["shared"]["clients"].values()),
        }  # fmt: skip
        states = {k: DONE if v else TODO for k, v in states.items()}
        for level in LEVEL_LABELS:
            up = self._connection.is_up(level)
            states[level] = DONE if self._connection.checked(level) else REDO if up else TODO
        states["benvenuto"] = DONE if states["condivisa"] == DONE else TODO
        states["riepilogo"] = TODO
        return states

    def _kibana_checked(self, environment):
        """The secret passed its last test call, and nothing replaced or rejected it since."""
        v = self._value(KIBANA[environment], environment)
        if v is None or v["last_used"] is None:
            return False
        return v["last_used"] >= v["set_at"] and (v["last_rejected"] is None or v["last_used"] >= v["last_rejected"])

    def _value(self, name, environment):
        secret = next(s for s in self._secrets.list() if s["name"] == name)
        v = next(v for v in secret["values"] if v["environment"] == environment)
        return v if v["set"] else None


def _known_level(level):
    if level not in LEVEL_LABELS:
        raise StepError(f"Nessun livello {level!r}")
