"""Collegamento: the steps of Connetti over the levels supervisor. Each step asks the page only for what cannot be
saved (the OTPs, the gcloud code), plus the PSK when it is missing and the 2nd level password when it is missing or
was rejected. The Desk never brings a level up on its own."""

import asyncio
import contextlib
import copy
import hashlib
import json

from tim_desk.configuration import FIELDS, belongs
from tim_desk.desk_secrets import SecretError
from tim_desk.levels import Level2Rejected, LevelFailed, XauthRejected
from tim_desk.registro import DESK

LEVELS = ("level1", "level2", "gcloud")
LEVEL_LABELS = {"level1": "1° livello", "level2": "2° livello"}
_STEP_NAMES = {"level1": "il 1° livello", "level2": "il 2° livello", "gcloud": "gcloud"}
# The Connetti step each level's login answers.
_LOGIN_STEP = {"level1": "otp1", "level2": "level2"}
DOWN, CONNECTING, UP, EXPIRED = "down", "connecting", "up", "expired"
PSK, PASSWORD = "PSK_1_LIVELLO", "PASSWORD_2_LIVELLO"
# What the gcloud login reaches: its proxy is the one the corporate PAC gives for Google's APIs.
GOOGLE_APIS = "https://oauth2.googleapis.com/"
XAUTH_REJECTED = (
    "Il 1° livello ha rifiutato il login: OTP sbagliata, oppure il tuo utente è già collegato da un'altra parte "
    "(per esempio con FortiClient)."
)
# Connetti needs everything mandatory in the configuration, and the matricola too.
_MATRICOLA = next(f for f in FIELDS if f.path == ("personal", "matricola"))


class StepError(ValueError):
    """The request does not fit the step in course: nothing was done."""


class Busy(Exception):
    pass


def _ago(seconds):
    m = max(0, int(seconds)) // 60
    return f"{m // 60} h {m % 60} min fa" if m >= 60 else f"{m} min fa"


class Connection:
    def __init__(self, *, levels, registro, events, desk_secrets, configuration, pac, clock):
        self._levels = levels
        self._registro = registro
        self._events = events
        self._secrets = desk_secrets
        self._configuration = configuration
        self._pac = pac
        self._clock = clock
        self._state = {k: {"state": DOWN, "since": None} for k in LEVELS}
        self._used = {}  # level -> fingerprint of the data it came up with
        self._step = None
        self._error = None
        self._password_rejected = False
        self._lock = asyncio.Lock()

    def snapshot(self):
        return {
            "levels": copy.deepcopy(self._state),
            "step": copy.deepcopy(self._step),
            "error": self._error,
            "pac": self._pac.status(),
        }

    def is_up(self, level):
        return self._state[level]["state"] == UP

    async def check_gcloud(self):
        """Asks gcloud for a token while its login is up: a refresh Google refuses means the login expired. Not with
        the 1st level down, the only way to Google's APIs: a login still good would look expired."""
        since = self._state["gcloud"]["since"]
        if not self.is_up("gcloud") or not self.is_up("level1"):
            return
        try:
            await self._levels.gcloud_token(https_proxy=self._pac.https_proxy(GOOGLE_APIS))
        except LevelFailed as e:
            self.expire_gcloud(str(e), since)

    def expire_gcloud(self, error, since):
        """Marks expired the gcloud login that was up since `since`; a login done again in the meantime stays."""
        state = self._state["gcloud"]
        if state["state"] != UP or state["since"] != since:
            return
        self._state["gcloud"] = {**state, "state": EXPIRED, "error": error}
        self._changed()
        self._registro.add(DESK, f"gcloud: login scaduto ({error})")

    def down_level_for(self, host):
        """The level the host needs that is down ("level1" before "level2"), by the levels' domains and networks of
        the shared configuration, or None."""
        shared = self._configuration.read()["shared"]
        for level in ("level1", "level2"):
            if not self.is_up(level) and belongs(host, shared[level]):
                return level
        return None

    def exits(self, url):
        """The exits to try in order towards a URL: the corporate PAC's (None for direct, (host, port) for a proxy),
        DIRECT as the last. The PAC is the TIM network's: with the 1st level down, only DIRECT."""
        exits = list(self._pac.exits(url)) if self.is_up("level1") else []
        if None not in exits:
            exits.append(None)
        return exits

    def checked(self, level):
        """The level is up with the data the configuration and the secrets hold now: changing any of it (gateway, PSK,
        password, …) makes its check stale."""
        return self.is_up(level) and self._used.get(level) == self._fingerprint(level)

    # ---- the page's actions ----

    async def connect(self):
        async with self._busy():
            self._error = None
            if self._step is None:
                self._settings()
                await self._next_step()

    async def submit(self, given):
        async with self._busy():
            await self._submit(given)

    async def level_login(self, level, given):
        """One level's login on its own, for the guided setup: after a rejection Connetti has dropped its step, and
        this asks it again on the spot. Returns the error to show, or None once the level is up with its data."""
        async with self._busy():
            if self._step is None:
                self._error = None
                self._settings((level,))
                await self._next_step()
            if not self._step or self._step["name"] != _LOGIN_STEP[level]:
                raise StepError(f"Il {LEVEL_LABELS[level]} non può chiedere l'OTP adesso")
            await self._submit(given)
            return None if self.checked(level) else self._error or f"Il {LEVEL_LABELS[level]} non è salito"

    async def _submit(self, given):
        if self._step is None:
            raise StepError("Nessun passo in attesa: premi Connetti")
        name = self._step["name"]
        if name == "psk":
            self._save(PSK, _text(given, "psk", "Scrivi la PSK del 1° livello"))
            self._error = None
            await self._next_step()
        elif name == "otp1":
            await self._level1(_text(given, "otp", "Scrivi l'OTP del 1° livello"))
        elif name == "level2":
            password = given.get("password") if isinstance(given.get("password"), str) else ""
            await self._level2(_text(given, "otp", "Scrivi l'OTP del 2° livello"), password)
        elif name == "gcloud" and given.get("skip"):
            self._step = self._error = None
            await self._levels.gcloud_login_cancel()
        elif name == "gcloud":
            await self._gcloud(_text(given, "code", "Incolla il codice che Google ti mostra"))

    async def close(self, step=None):
        """Scollega: everything (the gcloud logout, the 2nd level, then the 1st), or one step with what cannot stay up
        without it (the 2nd level on the 1st); gcloud stays logged in when only levels close. The Desk stays up."""
        async with self._busy():
            if step is None:
                await self._close("Scollega")
            elif step not in LEVELS:
                raise StepError("Scollega conosce il 1° livello, il 2° livello e gcloud")
            elif not self.is_up(step):
                raise StepError(f"Niente da scollegare: {_STEP_NAMES[step]} non è su")
            elif step == "gcloud":
                await self._logout_gcloud("Scollega")
            else:
                await self._close("Scollega", ("level2", "level1") if step == "level1" else ("level2",), gcloud=False)

    async def free_check(self, level):
        """The check before a level's OTP, which costs no PingID code: the 1st level gateway's name resolves, the 2nd
        level server answers on 443 through the 1st level. A level up with data changed since is closed first (the 1st
        with the 2nd on it). Raises LevelFailed when the check fails; for the 2nd level returns the pin of the
        server's certificate (None when the level is already checked)."""
        async with self._busy():
            s = self._read_settings()
            target = s["gateway"] if level == "level1" else s["server"]
            if not target:
                raise StepError(f"Manca in Configurazione: {LEVEL_LABELS[level]} · "
                                + ("Gateway" if level == "level1" else "Server"))  # fmt: skip
            if self.checked(level):
                return None
            if level == "level2" and not self.checked("level1"):
                raise StepError("Prima il 1° livello")
            if self._state[level]["state"] != DOWN:
                await self._close(
                    "dati cambiati", ("level2", "level1") if level == "level1" else ("level2",), gcloud=False
                )
            if level == "level1":
                await self._levels.level1_check(gateway=target)
                return None
            return await self._levels.level2_check(server=target)

    async def stop(self):
        """On SIGTERM: whatever is in course, log off gcloud and the 2nd level, then close the 1st."""
        await self._close("arresto del Desk")
        self._changed()

    # ---- the steps ----

    async def _next_step(self):
        level1, level2, gcloud = (self._state[k]["state"] for k in LEVELS)
        if level1 != UP:
            self._step = {"name": "otp1" if self._secret(PSK) else "psk"}
        elif level2 != UP:
            self._step = self._level2_step()
        elif gcloud != UP:
            try:
                url = await self._levels.gcloud_login_start(https_proxy=self._pac.https_proxy(GOOGLE_APIS))
            except LevelFailed as e:
                self._step, self._error = None, f"Il login gcloud non è partito: {e}"
                return
            self._step = {"name": "gcloud", "url": url}
        else:
            self._step = None

    async def _level1(self, otp):
        s = self._settings(("level1",))
        self._error = None
        self._set("level1", CONNECTING)
        try:
            up = await self._levels.level1_up(
                gateway=s["gateway"], group=s["group"], domain=s["user_domain"], user=s["matricola"],
                psk=self._secret(PSK), otp=otp,
            )  # fmt: skip
        except XauthRejected:
            self._stop_at("level1", XAUTH_REJECTED, "1° livello: login rifiutato all'XAuth")
            return
        except LevelFailed as e:
            self._stop_at("level1", f"Il 1° livello non è salito: {e}", f"1° livello non collegato: {e}")
            return
        self._set("level1", UP, address=up.address)
        self._used["level1"] = self._fingerprint("level1")
        self._secrets.mark_used(PSK, None)
        self._registro.add(DESK, f"1° livello su ({up.address})")
        if s["pac_url"]:
            error = await self._pac.download(s["pac_url"], up.address)
            self._registro.add(DESK, f"PAC aziendale {error}" if error else "PAC aziendale scaricato")
        await self._next_step()

    async def _level2(self, otp, typed):
        s = self._settings(("level2",))
        password = typed or self._secret(PASSWORD)
        if not password:
            raise StepError("Scrivi la password del 2° livello")
        self._error = None
        self._set("level2", CONNECTING)
        try:
            up = await self._levels.level2_up(
                server=s["server"], pins=s["pins"], user=s["matricola"].upper(), password=password, otp=otp
            )
        except Level2Rejected as e:
            self._set("level2", DOWN)
            if e.password:
                self._password_rejected = True
                if not typed:
                    self._secrets.mark_rejected(PASSWORD, None)
                self._registro.add(DESK, "2° livello: password rifiutata")
                self._error = "Il 2° livello ha rifiutato la password: riscrivila, con una nuova OTP."
            else:
                self._registro.add(DESK, "2° livello: OTP rifiutata")
                self._error = "Il 2° livello ha rifiutato l'OTP: scrivine una nuova."
            self._step = self._level2_step()
            return
        except LevelFailed as e:
            self._set("level2", DOWN)
            self._registro.add(DESK, f"2° livello non collegato: {e}")
            self._error = f"Il 2° livello non è salito: {e}"
            return
        if typed:
            self._save(PASSWORD, typed)
        self._secrets.mark_used(PASSWORD, None)
        self._password_rejected = False
        self._set("level2", UP)
        self._used["level2"] = self._fingerprint("level2")
        self._registro.add(DESK, "2° livello su (Ivanti)")
        if up.killed:
            opened = f"aperta {_ago(self._clock.now() - up.killed.opened_at)}, " if up.killed.opened_at else ""
            self._registro.add(
                DESK, f"2° livello: uccisa la sessione rimasta sul server ({opened}da {up.killed.address})"
            )
        await self._next_step()

    async def _gcloud(self, code):
        self._error = None
        self._set("gcloud", CONNECTING)
        try:
            account = await self._levels.gcloud_login_finish(code)
        except LevelFailed as e:
            self._stop_at("gcloud", f"Il login gcloud non è riuscito: {e}. Premi Connetti per un nuovo link.",
                          f"gcloud: login non riuscito: {e}")  # fmt: skip
            return
        self._set("gcloud", UP, account=account)
        self._registro.add(DESK, f"gcloud: login fatto come {account}")
        self._step = None

    async def _close(self, why, levels=("level2", "level1"), gcloud=True):
        if self._step and self._step["name"] == "gcloud":
            await self._levels.gcloud_login_cancel()
        self._step = self._error = None
        # The gcloud logout reaches Google through the 1st level only: it goes along with the 2nd level's logoff, and
        # Arresta stays within its time.
        first = [self._close_level(levels[0], why)] + ([self._logout_gcloud(why)] if gcloud else [])
        await asyncio.gather(*first)
        for level in levels[1:]:
            await self._close_level(level, why)

    async def _close_level(self, level, why):
        was = self._state[level]["state"]
        await getattr(self._levels, f"{level}_down")()
        self._set(level, DOWN)
        if was != DOWN:
            self._registro.add(DESK, f"{LEVEL_LABELS[level]} giù ({why})")

    async def _logout_gcloud(self, why):
        if self._state["gcloud"]["state"] not in (UP, EXPIRED):
            return
        revoked = await self._levels.gcloud_logout(
            https_proxy=self._pac.https_proxy(GOOGLE_APIS), revoke=self.is_up("level1")
        )
        self._set("gcloud", DOWN)
        self._registro.add(DESK, f"gcloud: logout ({why})" if revoked else
                           f"gcloud: logout ({why}), credenziali cancellate solo nel Desk: revoca non arrivata a Google")  # fmt: skip

    # ---- helpers ----

    @contextlib.asynccontextmanager
    async def _busy(self):
        if self._lock.locked():
            raise Busy("Il Desk sta già lavorando al collegamento: aspetta che finisca")
        async with self._lock:
            try:
                yield
            finally:
                self._changed()

    def _changed(self):
        self._events.publish("collegamento", self.snapshot())

    def _set(self, level, state, **more):
        self._state[level] = {"state": state, "since": self._clock.now() if state == UP else None, **more}
        if state != UP:
            self._used.pop(level, None)
        if state == CONNECTING:
            # The page shows the wait at once; everything else it learns when the action is over.
            self._changed()

    def _stop_at(self, level, error, event):
        self._set(level, DOWN)
        self._step, self._error = None, error
        self._registro.add(DESK, event)

    def _level2_step(self):
        return {"name": "level2", "password": self._password_rejected or not self._secret(PASSWORD)}

    def _settings(self, levels=("level1", "level2")):
        """The settings, once nothing mandatory for the given levels is missing (Connetti needs both)."""
        s = self._read_settings()
        missing = self._configuration.missing(levels) + ([_MATRICOLA.name] if not s["matricola"] else [])
        if missing:
            raise StepError("Per collegarti manca in Configurazione: " + ", ".join(missing))
        return s

    def _read_settings(self):
        doc = self._configuration.read()
        shared = doc["shared"]
        return {
            "gateway": shared["level1"]["gateway"], "group": shared["level1"]["group"],
            "user_domain": shared["level1"]["user_domain"], "server": shared["level2"]["server"],
            "pins": shared["level2"]["pins"], "pac_url": shared["pac_url"], "matricola": doc["personal"]["matricola"],
        }  # fmt: skip

    def _secret(self, name):
        try:
            return self._secrets.reveal(name, None)
        except SecretError:
            return None

    def _fingerprint(self, level):
        doc = self._configuration.read()
        shared, matricola = doc["shared"], doc["personal"]["matricola"]
        if level == "level1":
            data = [*(shared["level1"][k] for k in ("gateway", "group", "user_domain")), matricola, self._secret(PSK)]
        else:
            data = [shared["level2"]["server"], shared["level2"]["pins"], matricola, self._secret(PASSWORD)]
        return hashlib.sha256(json.dumps(data).encode()).hexdigest()

    def _save(self, name, value):
        action = self._secrets.set(name, None, value)
        self._registro.add(DESK, f"Segreto {name} {action}")


def _text(given, key, error):
    value = given.get(key)
    if not isinstance(value, str) or not value.strip():
        raise StepError(error)
    return value.strip()
