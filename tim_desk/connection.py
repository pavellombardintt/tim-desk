"""Connection: the steps of Connect over the levels supervisor. Each step asks the page only for what cannot be
saved (the OTPs, the gcloud code), plus the PSK when it is missing and the 2nd level password when it is missing or
was rejected. The Desk never brings a level up on its own."""

import asyncio
import contextlib
import copy
import hashlib
import json

from tim_desk.configuration import FIELDS, FIELDS_BY_PATH, belongs
from tim_desk.desk_secrets import SecretError, secret_activity_message
from tim_desk.levels import Level2Rejected, LevelFailed, XauthRejected
from tim_desk.activity import DESK
from tim_desk.messages import CodedError, is_message, msg

LEVELS = ("level1", "level2", "gcloud")
VPN_LEVELS = ("level1", "level2")
# The Connect step each level's login answers.
_LOGIN_STEP = {"level1": "otp1", "level2": "level2"}
DOWN, CONNECTING, UP, EXPIRED = "down", "connecting", "up", "expired"
PSK, PASSWORD = "PSK_1_LIVELLO", "PASSWORD_2_LIVELLO"
# What the gcloud login reaches: its proxy is the one the corporate PAC gives for Google's APIs.
GOOGLE_APIS = "https://oauth2.googleapis.com/"
XAUTH_REJECTED = msg("connection_xauth_rejected")
# Connect needs everything mandatory in the configuration, and the matricola too.
_MATRICOLA = next(f for f in FIELDS if f.path == ("personal", "matricola"))


class StepError(CodedError, ValueError):
    """The request does not fit the step in course: nothing was done."""


class Busy(CodedError):
    pass


def _level_msg(level):
    return msg(f"level.{level}")


class Connection:
    def __init__(self, *, levels, activity, events, desk_secrets, configuration, pac, clock):
        self._levels = levels
        self._activity = activity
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
            "error": copy.deepcopy(self._error),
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
            self.expire_gcloud(e.message, since)

    def expire_gcloud(self, error, since):
        """Marks expired the gcloud login that was up since `since`; a login done again in the meantime stays."""
        state = self._state["gcloud"]
        if state["state"] != UP or state["since"] != since:
            return
        detail = error if is_message(error) else msg("raw", text=str(error))
        self._state["gcloud"] = {**state, "state": EXPIRED, "error": detail}
        self._changed()
        self._activity.add(DESK, msg("connection_gcloud_expired", detail=detail))

    def down_level_for(self, host):
        """The level the host needs that is down ("level1" before "level2"), by the levels' domains and networks of
        the shared configuration, or None."""
        shared = self._configuration.read()["shared"]
        for level in VPN_LEVELS:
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
        """One level's login on its own, for the guided setup: after a rejection Connect has dropped its step, and
        this asks it again on the spot. Returns the coded error to show, or None once the level is up with its data."""
        async with self._busy():
            if self._step is None:
                self._error = None
                self._settings((level,))
                await self._next_step()
            if not self._step or self._step["name"] != _LOGIN_STEP[level]:
                raise StepError("connection_cannot_ask_otp", level=_level_msg(level))
            await self._submit(given)
            return None if self.checked(level) else self._error or msg("connection_level_not_up", level=_level_msg(level))

    async def _submit(self, given):
        if self._step is None:
            raise StepError("connection_no_step")
        name = self._step["name"]
        if name == "psk":
            self._save(PSK, _text(given, "psk", "connection_enter_psk"))
            self._error = None
            await self._next_step()
        elif name == "otp1":
            await self._level1(_text(given, "otp", "connection_enter_otp1"))
        elif name == "level2":
            password = given.get("password") if isinstance(given.get("password"), str) else ""
            await self._level2(_text(given, "otp", "connection_enter_otp2"), password)
        elif name == "gcloud" and given.get("skip"):
            self._step = self._error = None
            await self._levels.gcloud_login_cancel()
        elif name == "gcloud":
            await self._gcloud(_text(given, "code", "connection_enter_gcloud_code"))

    async def close(self, step=None):
        """Close: everything (the gcloud logout, the 2nd level, then the 1st), or one step with what cannot stay up
        without it (the 2nd level on the 1st); gcloud stays logged in when only levels close. The Desk stays up."""
        async with self._busy():
            if step is None:
                await self._close("close")
            elif step not in LEVELS:
                raise StepError("connection_close_unknown_step")
            elif not self.is_up(step):
                raise StepError("connection_step_not_up", step=msg(f"level_article.{step}"))
            elif step == "gcloud":
                await self._logout_gcloud("close")
            else:
                await self._close("close", ("level2", "level1") if step == "level1" else ("level2",), gcloud=False)

    async def free_check(self, level):
        """The check before a level's OTP, which costs no PingID code: the 1st level gateway's name resolves, the 2nd
        level server answers on 443 through the 1st level. A level up with data changed since is closed first (the 1st
        with the 2nd on it). Raises LevelFailed when the check fails; for the 2nd level returns the pin of the
        server's certificate (None when the level is already checked)."""
        async with self._busy():
            s = self._read_settings()
            target = s["gateway"] if level == "level1" else s["server"]
            if not target:
                field_path = "shared.level1.gateway" if level == "level1" else "shared.level2.server"
                raise StepError("connection_missing_field", field=FIELDS_BY_PATH[field_path].message)
            if self.checked(level):
                return None
            if level == "level2" and not self.checked("level1"):
                raise StepError("connection_level1_first")
            if self._state[level]["state"] != DOWN:
                await self._close(
                    "data_changed", ("level2", "level1") if level == "level1" else ("level2",), gcloud=False
                )
            if level == "level1":
                await self._levels.level1_check(gateway=target)
                return None
            return await self._levels.level2_check(server=target)

    async def stop(self):
        """On SIGTERM: whatever is in course, log off gcloud and the 2nd level, then close the 1st."""
        await self._close("desk_stop")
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
                self._step, self._error = None, msg("connection_gcloud_start_failed", detail=e.message)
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
            self._stop_at("level1", XAUTH_REJECTED, msg("connection_xauth_rejected_activity"))
            return
        except LevelFailed as e:
            self._stop_at(
                "level1",
                msg("connection_level_not_up_detail", level=_level_msg("level1"), detail=e.message),
                msg("connection_level_not_connected", level=_level_msg("level1"), detail=e.message),
            )
            return
        self._set("level1", UP, address=up.address)
        self._used["level1"] = self._fingerprint("level1")
        self._secrets.mark_used(PSK, None)
        self._activity.add(DESK, msg("connection_level1_up", address=up.address))
        if s["pac_url"]:
            error = await self._pac.download(s["pac_url"], up.address)
            if error:
                self._activity.add(DESK, msg("pac_download_failed_activity", **error["params"]))
            else:
                self._activity.add(DESK, msg("pac_downloaded"))
        await self._next_step()

    async def _level2(self, otp, typed):
        s = self._settings(("level2",))
        password = typed or self._secret(PASSWORD)
        if not password:
            raise StepError("connection_enter_password2")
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
                self._activity.add(DESK, msg("connection_level2_password_rejected_activity"))
                self._error = msg("connection_level2_password_rejected")
            else:
                self._activity.add(DESK, msg("connection_level2_otp_rejected_activity"))
                self._error = msg("connection_level2_otp_rejected")
            self._step = self._level2_step()
            return
        except LevelFailed as e:
            self._set("level2", DOWN)
            self._activity.add(DESK, msg("connection_level_not_connected", level=_level_msg("level2"), detail=e.message))
            self._error = msg("connection_level_not_up_detail", level=_level_msg("level2"), detail=e.message)
            return
        if typed:
            self._save(PASSWORD, typed)
        self._secrets.mark_used(PASSWORD, None)
        self._password_rejected = False
        self._set("level2", UP)
        self._used["level2"] = self._fingerprint("level2")
        self._activity.add(DESK, msg("connection_level2_up"))
        if up.killed:
            if up.killed.opened_at:
                self._activity.add(
                    DESK,
                    msg(
                        "connection_level2_session_killed_opened",
                        opened_ago=msg("fmt_ago", seconds=max(0, int(self._clock.now() - up.killed.opened_at))),
                        address=up.killed.address,
                    ),
                )
            else:
                self._activity.add(DESK, msg("connection_level2_session_killed", address=up.killed.address))
        await self._next_step()

    async def _gcloud(self, code):
        self._error = None
        self._set("gcloud", CONNECTING)
        try:
            account = await self._levels.gcloud_login_finish(code)
        except LevelFailed as e:
            self._stop_at(
                "gcloud",
                msg("connection_gcloud_failed", detail=e.message),
                msg("connection_gcloud_failed_activity", detail=e.message),
            )
            return
        self._set("gcloud", UP, account=account)
        self._activity.add(DESK, msg("connection_gcloud_up", account=account))
        self._step = None

    async def _close(self, why, levels=("level2", "level1"), gcloud=True):
        if self._step and self._step["name"] == "gcloud":
            await self._levels.gcloud_login_cancel()
        self._step = self._error = None
        # The gcloud logout reaches Google through the 1st level only: it goes along with the 2nd level's logoff, and
        # The Desk's stop stays within its time.
        first = [self._close_level(levels[0], why)] + ([self._logout_gcloud(why)] if gcloud else [])
        await asyncio.gather(*first)
        for level in levels[1:]:
            await self._close_level(level, why)

    async def _close_level(self, level, why):
        was = self._state[level]["state"]
        await getattr(self._levels, f"{level}_down")()
        self._set(level, DOWN)
        if was != DOWN:
            self._activity.add(DESK, msg("connection_level_down", level=_level_msg(level), why=msg(f"close_reason.{why}")))

    async def _logout_gcloud(self, why):
        if self._state["gcloud"]["state"] not in (UP, EXPIRED):
            return
        revoked = await self._levels.gcloud_logout(
            https_proxy=self._pac.https_proxy(GOOGLE_APIS), revoke=self.is_up("level1")
        )
        self._set("gcloud", DOWN)
        code = "connection_gcloud_logout" if revoked else "connection_gcloud_logout_local_only"
        self._activity.add(DESK, msg(code, why=msg(f"close_reason.{why}")))

    # ---- helpers ----

    @contextlib.asynccontextmanager
    async def _busy(self):
        if self._lock.locked():
            raise Busy("connection_busy")
        async with self._lock:
            try:
                yield
            finally:
                self._changed()

    def _changed(self):
        self._events.publish("connection", self.snapshot())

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
        self._activity.add(DESK, event)

    def _level2_step(self):
        return {"name": "level2", "password": self._password_rejected or not self._secret(PASSWORD)}

    def _settings(self, levels=("level1", "level2")):
        """The settings, once nothing mandatory for the given levels is missing (Connect needs both)."""
        s = self._read_settings()
        missing = [f.message for f in self._configuration.missing(levels)]
        if not s["matricola"]:
            missing.append(_MATRICOLA.message)
        if missing:
            raise StepError("connection_missing_config", fields=missing)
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
        self._activity.add(DESK, secret_activity_message(action, name, None))


def _text(given, key, error_code):
    value = given.get(key)
    if not isinstance(value, str) or not value.strip():
        raise StepError(error_code)
    return value.strip()
