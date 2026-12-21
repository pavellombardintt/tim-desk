"""The levels supervisor: owns the 1st level (strongSwan), the 2nd level (openconnect --protocol=pulse, Ivanti) and the
gcloud login inside the container. It only runs one login, one logoff, one free check (of the guided setup) or one
gcloud question (of the user lane: the token, a cluster's endpoint and CA) when asked, and says how it went; the steps
of Connect are the Desk's (`connection.py`). In the tests a fake stands in for it, with the same methods and answers.

Not covered by the tests: checked by hand on the TIM network (docs/manual-checks.md)."""

import asyncio
import base64
import contextlib
import email.utils
import hashlib
import json
import logging
import os
import re
import shutil
import signal
import ssl
from dataclasses import dataclass
from pathlib import Path

log = logging.getLogger("tim_desk.levels")

# The routing scripts of the 2nd level, copied into the image (container/).
NETWORK_DIR = Path(os.environ.get("TIM_DESK_NETWORK_DIR", "/opt/desk/network"))
CHARON = "/usr/lib/ipsec/charon"
VICI_SOCKET = Path("/var/run/charon.vici")
SWANCTL_CONF = Path("/etc/swanctl/conf.d/tim1.conf")
RESOLV, RESOLV_BASE = Path("/etc/resolv.conf"), Path("/run/resolv.conf.base")
TUN = "tun1"
LEVEL1_TIMEOUT = 30
LEVEL2_TIMEOUT = 90
LOGOFF_WAIT = 7  # each level gets this much (plus 2 s) to close on SIGTERM, within the 20 s __main__ gives them
GCLOUD_TIMEOUT = 60
GCLOUD_LOGOUT_TIMEOUT = 8  # alongside the 2nd level's logoff, within the 20 s of the Desk's stop
CHECK_TIMEOUT = 10  # the free checks of the guided setup, before an OTP
PROMPT_QUIET = 0.3  # a line ending with ":" and no output after it for this long is openconnect asking

_XAUTH_FAILED = re.compile(r"XAuth authentication of .* failed|after failed XAuth authentication")
_SAFE = re.compile(r"[A-Za-z0-9._@:-]+")
_CONNECTED = re.compile(r"\b(Configured|Connected) as\b")
_OLD_SESSION = re.compile(r"-\s+(\S+) from (\S+) at (.+)$")


@dataclass(frozen=True)
class Level1Up:
    address: str  # the 1st level's own address, given by the gateway


@dataclass(frozen=True)
class KilledSession:
    """A 2nd level session left on the server ("Session limit reached"), killed to let the new login in."""

    address: str
    opened_at: float | None


@dataclass(frozen=True)
class Level2Up:
    killed: KilledSession | None = None


@dataclass(frozen=True)
class GcloudToken:
    token: str
    expiry: str  # RFC 3339, as kubectl's ExecCredential wants it


@dataclass(frozen=True)
class GkeCluster:
    endpoint: str  # the address `gcloud container clusters get-credentials` would write
    ca: str  # the cluster's CA certificate, base64 of its PEM


class LevelFailed(Exception):
    """A level or the gcloud login did not come up, or gcloud did not answer; the text says why, for the page."""


class XauthRejected(LevelFailed):
    """The 1st level gateway rejected user and OTP; nothing was retried."""


class Level2Rejected(LevelFailed):
    """The 2nd level rejected the login: the password, or only the OTP when the password had been accepted."""

    def __init__(self, reason, *, password):
        super().__init__(reason)
        self.password = password


class LevelsSupervisor:
    def __init__(self):
        self._charon = None
        self._openconnect = None
        self._openconnect_log = None
        self._gcloud = None

    # ---- the free checks, before an OTP is spent ----

    async def level1_check(self, *, gateway):
        """The 1st level gateway's name resolves."""
        _check_safe(gateway=gateway)
        try:
            await asyncio.wait_for(asyncio.get_running_loop().getaddrinfo(gateway, 500), CHECK_TIMEOUT)
        except TimeoutError:
            raise LevelFailed(f"il nome {gateway} non si risolve in {CHECK_TIMEOUT} s") from None
        except OSError as e:
            raise LevelFailed(f"il nome {gateway} non si risolve: {e.strerror or e}") from None

    async def level2_check(self, *, server):
        """The 2nd level server answers on 443, through the 1st level; returns the pin of its certificate, as
        openconnect's --servercert takes it. The certificate is not verified here: the user confirms the pin."""
        _check_safe(server=server)
        context = ssl.create_default_context()
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        try:
            _, writer = await asyncio.wait_for(asyncio.open_connection(server, 443, ssl=context), CHECK_TIMEOUT)
        except TimeoutError:
            raise LevelFailed(f"{server} non risponde sulla porta 443 in {CHECK_TIMEOUT} s") from None
        except (OSError, ssl.SSLError) as e:
            raise LevelFailed(f"{server} non risponde sulla porta 443: {e.strerror or e}") from None
        try:
            der = writer.get_extra_info("ssl_object").getpeercert(binary_form=True)
        finally:
            writer.close()
            with contextlib.suppress(OSError, ssl.SSLError):
                await writer.wait_closed()
        if not der:
            raise LevelFailed(f"{server} non ha presentato un certificato")
        return certificate_pin(der)

    # ---- 1st level: strongSwan, IKEv1 aggressive + XAuth ----

    async def level1_up(self, *, gateway, group, domain, user, psk, otp):
        _check_safe(gateway=gateway, gruppo=group, matricola=user)
        if domain:
            _check_safe(dominio=domain)
        await self._start_charon()
        _restore_resolv()
        xauth_user = f"{domain}\\{user}" if domain else user
        conf = _swanctl_conf(lan=await self._lan(), gateway=gateway, group=group, user=xauth_user, psk=psk, otp=otp)
        SWANCTL_CONF.parent.mkdir(parents=True, exist_ok=True)
        try:
            with os.fdopen(os.open(SWANCTL_CONF, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
                f.write(conf)
            rc, out = await _run("swanctl", "--load-all", "--noprompt")
        finally:
            # From here PSK and OTP live only inside charon.
            SWANCTL_CONF.unlink(missing_ok=True)
        if rc:
            raise LevelFailed(f"configurazione di strongSwan non caricata: {_last_line(out)}")
        rc, out = await _run(
            "swanctl", "--initiate", "--ike", "tim1", "--child", "tim1", "--timeout", str(LEVEL1_TIMEOUT),
            timeout=LEVEL1_TIMEOUT + 10,
        )  # fmt: skip
        _log_lines("swanctl", out)
        if rc:
            # keyingtries = 1, and whatever is left of the attempt goes: user and OTP are never sent twice.
            await _run("swanctl", "--terminate", "--ike", "tim1", "--force", timeout=10)
            if _XAUTH_FAILED.search(out):
                raise XauthRejected("XAuth rifiutato dal gateway")
            raise LevelFailed(_last_line(out))
        rc, out = await _run("ip", "-4", "-o", "addr", "show", "dev", "eth0")
        address = re.search(r"inet (\S+)/32", out)
        return Level1Up(address=address[1] if address else "indirizzo sconosciuto")

    async def level1_down(self):
        if self._charon is None or self._charon.returncode is not None:
            return
        rc, out = await _run("swanctl", "--terminate", "--ike", "tim1", "--timeout", str(LOGOFF_WAIT),
                             timeout=LOGOFF_WAIT + 2)  # fmt: skip
        _log_lines("swanctl", out)
        _restore_resolv()

    async def _start_charon(self):
        if self._charon is not None and self._charon.returncode is None:
            return
        self._charon = await asyncio.create_subprocess_exec(
            CHARON, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL, start_new_session=True
        )
        for _ in range(50):
            if VICI_SOCKET.exists():
                return
            await asyncio.sleep(0.2)
        raise LevelFailed("strongSwan (charon) non è partito")

    @staticmethod
    async def _lan():
        rc, out = await _run("ip", "-4", "route", "show", "dev", "eth0", "proto", "kernel")
        if rc or not out.split():
            raise LevelFailed("rete del container non trovata su eth0")
        return out.split()[0]

    # ---- 2nd level: Ivanti with openconnect --protocol=pulse ----

    async def level2_up(self, *, server, pins, user, password, otp):
        _check_safe(server=server, matricola=user)
        await self.level2_down()
        await self._route_beside_level1()
        argv = [
            "openconnect", "--protocol=pulse", "--interface", TUN, "--script", str(NETWORK_DIR / "vpnc-wrapper.sh"),
            "--user", user, *(f"--servercert={pin}" for pin in pins), f"https://{server}",
        ]  # fmt: skip
        # Its own session: no signal meant for the Desk reaches it, only the SIGINT of level2_down (the logoff).
        proc = await asyncio.create_subprocess_exec(
            *argv, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
            start_new_session=True,
        )  # fmt: skip
        # Known at once: a SIGTERM in the middle of the login still finds it, and level2_down logs it off.
        self._openconnect = proc
        try:
            killed = await asyncio.wait_for(_dialogue(proc, password, otp), LEVEL2_TIMEOUT)
            await _wait_for_tun()
        except TimeoutError:
            self._openconnect = None
            await _end(proc)
            raise LevelFailed(f"nessuna risposta dal 2° livello in {LEVEL2_TIMEOUT} s") from None
        except LevelFailed:
            self._openconnect = None
            await _end(proc)
            raise
        self._openconnect_log = asyncio.create_task(_follow(proc))
        return Level2Up(killed=killed)

    async def level2_down(self):
        proc, self._openconnect = self._openconnect, None
        if proc is None:
            return
        if proc.returncode is None:
            # SIGINT: openconnect logs the session off on the server, then runs the vpnc-script.
            proc.send_signal(signal.SIGINT)
            try:
                await asyncio.wait_for(proc.wait(), LOGOFF_WAIT)
            except TimeoutError:
                log.warning("openconnect did not log off within %d s: killed", LOGOFF_WAIT)
                await _end(proc)
        if self._openconnect_log:
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(self._openconnect_log, 2)
            self._openconnect_log = None
        # Without its script (killed, or exited on its own) the 2nd level's routing would stay.
        await _run("ip", "rule", "del", "priority", "210")
        await _run("ip", "route", "flush", "table", "100")

    @staticmethod
    async def _route_beside_level1():
        # strongSwan's table 220 holds the 1st level's default route. Rule 200: the main table, but only for routes
        # more specific than a default (the 2nd level's excluded routes, pinned to the 1st level by pin-excludes.sh);
        # rule 210 (vpnc-wrapper.sh, while the 2nd level is up): its default route; rule 220: the 1st level.
        rc, rules = await _run("ip", "rule", "show")
        if not re.search(r"^200:", rules, re.M):
            await _run("ip", "rule", "add", "priority", "200", "lookup", "main", "suppress_prefixlength", "0")
        rc, sas = await _run("swanctl", "--list-sas", "--ike", "tim1")
        gateway = re.search(r"^\s*remote .* @ ([0-9a-fA-F.:]+)\[", sas, re.M)
        if "ESTABLISHED" not in sas or not gateway:
            raise LevelFailed("il 1° livello è giù")
        rc, route = await _run("ip", "route", "show", "default", "dev", "eth0")
        via = re.search(r"via (\S+)", route)
        if not via:
            raise LevelFailed("nessuna uscita su eth0 verso il gateway del 1° livello")
        # The 1st level's own packets keep leaving eth0, whatever routes the 2nd level pushes.
        await _run("ip", "route", "replace", f"{gateway[1]}/32", "via", via[1], "dev", "eth0")

    # ---- gcloud login ----

    async def gcloud_login_start(self, *, https_proxy):
        await self.gcloud_login_cancel()
        env = dict(os.environ)
        await _gcloud_proxy(https_proxy)
        if https_proxy:
            # The code exchange of the login ignores gcloud's proxy/* settings and reads only the environment.
            env["HTTPS_PROXY"] = env["HTTP_PROXY"] = https_proxy
        proc = await asyncio.create_subprocess_exec(
            "gcloud", "auth", "login", "--no-launch-browser", stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, env=env,
        )  # fmt: skip
        self._gcloud = proc
        seen = []
        try:
            while True:
                line = await asyncio.wait_for(proc.stdout.readline(), GCLOUD_TIMEOUT)
                if not line:
                    raise LevelFailed(_last_line("\n".join(seen)))
                text = line.decode(errors="replace").strip()
                seen.append(text)
                if text.startswith("https://"):
                    return text
        except TimeoutError:
            await self.gcloud_login_cancel()
            raise LevelFailed(f"gcloud non ha dato il link in {GCLOUD_TIMEOUT} s") from None
        except LevelFailed:
            await self.gcloud_login_cancel()
            raise

    async def gcloud_login_finish(self, code):
        proc, self._gcloud = self._gcloud, None
        if proc is None or proc.returncode is not None:
            raise LevelFailed("il login gcloud non è più in corso")
        proc.stdin.write(code.encode() + b"\n")
        await proc.stdin.drain()
        proc.stdin.close()
        try:
            out = await asyncio.wait_for(proc.stdout.read(), GCLOUD_TIMEOUT)
            await proc.wait()
        except TimeoutError:
            await _end(proc)
            raise LevelFailed(f"gcloud non ha risposto in {GCLOUD_TIMEOUT} s") from None
        text = out.decode(errors="replace")
        _log_lines("gcloud", text)
        if proc.returncode:
            raise LevelFailed(_last_line(text))
        account = re.search(r"logged in as \[([^\]]+)\]", text)
        return account[1] if account else "account sconosciuto"

    async def gcloud_login_cancel(self):
        proc, self._gcloud = self._gcloud, None
        if proc is not None:
            await _end(proc)

    async def gcloud_logout(self, *, https_proxy, revoke):
        """Logs gcloud off: Google revokes the login (only when `revoke`, with the 1st level up), else the credentials
        go only from the container, as gcloud keeps them when the revocation fails. True when Google revoked it."""
        await self.gcloud_login_cancel()
        if revoke:
            env = dict(os.environ)
            if https_proxy:
                env["HTTPS_PROXY"] = env["HTTP_PROXY"] = https_proxy
            rc, out = await _run("gcloud", "auth", "revoke", "--all", "--quiet", timeout=GCLOUD_LOGOUT_TIMEOUT, env=env)
            _log_lines("gcloud", out)
            if rc == 0:
                return True
        config = Path(os.environ.get("CLOUDSDK_CONFIG") or Path.home() / ".config" / "gcloud")
        for name in ("credentials.db", "access_tokens.db"):
            (config / name).unlink(missing_ok=True)
        shutil.rmtree(config / "legacy_credentials", ignore_errors=True)
        await _run("gcloud", "config", "unset", "account")
        return False

    # ---- what the user lane asks gcloud, once logged in ----

    async def gcloud_token(self, *, https_proxy):
        """The gcloud user's access token, refreshed by gcloud when near its expiry."""
        out = await _gcloud_json(https_proxy, "config", "config-helper", "--format=json")
        try:
            return GcloudToken(out["credential"]["access_token"], out["credential"]["token_expiry"])
        except (KeyError, TypeError):
            raise LevelFailed("gcloud config config-helper non ha dato un token") from None

    async def gke_cluster(self, *, project, location, name, https_proxy):
        out = await _gcloud_json(
            https_proxy, "container", "clusters", "describe", name, f"--location={location}", f"--project={project}",
            "--format=json",
        )  # fmt: skip
        try:
            return GkeCluster(out["endpoint"], out["masterAuth"]["clusterCaCertificate"])
        except (KeyError, TypeError):
            raise LevelFailed(f"gcloud non dà endpoint e CA del cluster {name}") from None


async def _gcloud_json(https_proxy, *args):
    """A gcloud command's JSON answer. Its token refresh reaches oauth2.googleapis.com, which only the corporate proxy
    reaches: gcloud's proxy/* settings do not cover it, the environment does."""
    env = dict(os.environ)
    if https_proxy:
        env["HTTPS_PROXY"] = env["HTTP_PROXY"] = https_proxy
    proc = await asyncio.create_subprocess_exec(
        "gcloud", *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=env
    )
    try:
        out, err = await asyncio.wait_for(proc.communicate(), GCLOUD_TIMEOUT)
    except TimeoutError:
        await _end(proc)
        raise LevelFailed(f"gcloud non ha risposto in {GCLOUD_TIMEOUT} s") from None
    if proc.returncode:
        text = err.decode(errors="replace")
        _log_lines("gcloud", text)
        raise LevelFailed(_last_line(text))
    try:
        return json.loads(out)
    except ValueError:
        raise LevelFailed(f"gcloud {args[0]} non ha risposto in JSON") from None


async def _dialogue(proc, password, otp):
    """Answers openconnect's prompts until the tunnel is configured; returns the old session it killed, if any.
    Each prompt follows the form message openconnect prints before it: the password is given once, the OTP once,
    and asking either again means it was rejected. After "Session limit reached" openconnect lists the sessions left
    on the server and asks which one to kill, by id; with only one it picks it by itself."""
    sent, form, killed, session_limit = set(), None, None, False
    old_sessions = {}  # id -> KilledSession
    pending, recent = "", []
    while True:
        try:
            if pending.rstrip().endswith(":"):
                chunk = await asyncio.wait_for(proc.stdout.read(4096), PROMPT_QUIET)
            else:
                chunk = await proc.stdout.read(4096)
        except TimeoutError:
            label, pending = pending.strip(), ""
            log.info("openconnect asks: %s", label)
            if session_limit and old_sessions:
                session_limit = False
                answer = min(old_sessions, key=lambda sid: old_sessions[sid].opened_at or 0)
                killed = old_sessions[answer]
            else:
                kind = form or ("otp" if "password" in sent else "password")
                if kind == "expired":
                    raise LevelFailed("la password del 2° livello è scaduta: cambiala da un client Ivanti") from None
                if kind in sent:
                    raise Level2Rejected(f"{label} chiesta di nuovo", password=kind == "password") from None
                sent.add(kind)
                answer = password if kind == "password" else otp
            form = None
            proc.stdin.write(answer.encode() + b"\n")
            await proc.stdin.drain()
            continue
        if not chunk:
            await proc.wait()
            reason = _last_line("\n".join(recent))
            if "Authentication failure" in reason or "authentication failure" in "\n".join(recent):
                raise Level2Rejected(reason, password="otp" not in sent)
            raise LevelFailed(reason)
        pending += chunk.decode(errors="replace")
        *lines, pending = pending.split("\n")
        for line in (raw.rstrip("\r") for raw in lines):
            if not line.strip():
                continue
            log.info("openconnect: %s", line)
            recent = [*recent[-9:], line]
            if "Enter user credentials" in line:
                form = "password"
            elif "Enter secondary credentials" in line or "Token code request" in line:
                form = "otp"
            elif "Password expired" in line:
                form = "expired"
            elif "Session limit reached" in line:
                session_limit = True
            elif session_limit and line.startswith("Session:"):
                session_limit = False  # one session only: openconnect chose it and printed its own answer
            elif session_limit and (old := _OLD_SESSION.search(line)):
                old_sessions[old[1]] = KilledSession(old[2], _when(old[3]))
                if len(old_sessions) == 1:
                    killed = old_sessions[old[1]]
            elif _CONNECTED.search(line):
                return killed


async def _follow(proc):
    """openconnect's lines while the 2nd level is up, into the Desk's log."""
    while line := await proc.stdout.readline():
        if text := line.decode(errors="replace").strip():
            log.info("openconnect: %s", text)
    log.info("openconnect exited with %s", await proc.wait())


async def _wait_for_tun():
    for _ in range(30):
        rc, out = await _run("ip", "-4", "-o", "addr", "show", "dev", TUN)
        if rc == 0 and " inet " in f" {out}":
            return
        await asyncio.sleep(0.5)
    raise LevelFailed(f"{TUN} senza indirizzo dopo il login")


async def _gcloud_proxy(https_proxy):
    """gcloud's own proxy/* settings, for its API calls after the login."""
    if https_proxy:
        host, _, port = https_proxy.removeprefix("http://").rpartition(":")
        for key, value in (("type", "http"), ("address", host), ("port", port)):
            await _run("gcloud", "config", "set", f"proxy/{key}", value)
    else:
        for key in ("type", "address", "port"):
            await _run("gcloud", "config", "unset", f"proxy/{key}")


async def _run(*argv, timeout=30, env=None):
    proc = await asyncio.create_subprocess_exec(
        *argv, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, env=env
    )
    try:
        out, _ = await asyncio.wait_for(proc.communicate(), timeout)
    except TimeoutError:
        await _end(proc)
        return -1, f"{argv[0]}: nessuna risposta in {timeout} s"
    except asyncio.CancelledError:
        with contextlib.suppress(ProcessLookupError):
            proc.kill()
        raise
    return proc.returncode, out.decode(errors="replace")


async def _end(proc):
    if proc.returncode is None:
        with contextlib.suppress(ProcessLookupError):
            proc.kill()
        await proc.wait()


def _check_safe(**values):
    # They end up in strongSwan's configuration and on openconnect's command line.
    for what, value in values.items():
        if not _SAFE.fullmatch(value or ""):
            raise LevelFailed(f"{what} non valido in Configurazione: {value!r}")


def _restore_resolv():
    # The levels rewrite /etc/resolv.conf and do not always put it back: the copy taken before the first one.
    if RESOLV_BASE.exists():
        shutil.copyfile(RESOLV_BASE, RESOLV)
    else:
        shutil.copyfile(RESOLV, RESOLV_BASE)


def certificate_pin(der):
    """openconnect's pin of a certificate: "pin-sha256:" and the Base64 SHA-256 of its SubjectPublicKeyInfo."""
    certificate = _der_element(der, 0)[1]
    tbs = _der_children(certificate)[0][1]
    fields = _der_children(tbs)
    if fields[0][0] == 0xA0:  # the optional [0] version
        fields = fields[1:]
    # serialNumber, signature, issuer, validity, subject, then subjectPublicKeyInfo
    spki = fields[5][2]
    return "pin-sha256:" + base64.b64encode(hashlib.sha256(spki).digest()).decode()


def _der_children(content):
    """(tag, content, whole element) of each DER element in the content of a SEQUENCE."""
    out, at = [], 0
    while at < len(content):
        tag, inner, end = _der_element(content, at)
        out.append((tag, inner, content[at:end]))
        at = end
    return out


def _der_element(der, at):
    tag, length, at = der[at], der[at + 1], at + 2
    if length & 0x80:
        size = length & 0x7F
        length, at = int.from_bytes(der[at:at + size], "big"), at + size
    return tag, der[at:at + length], at + length


def _swanctl_secret(value):
    # 0s + Base64: any character of a PSK or an OTP, with nothing to escape.
    return "0s" + base64.b64encode(value.encode()).decode()


def _swanctl_conf(*, lan, gateway, group, user, psk, otp):
    # swanctl.conf strings escape a backslash ("domain\user") as two.
    xauth_id = '"' + user.replace("\\", "\\\\") + '"'
    return f"""connections {{
  # the container's own network (port publishing towards Windows) never enters the tunnel
  lan {{
    children {{
      lan {{
        local_ts = {lan}
        remote_ts = {lan}
        mode = pass
        start_action = trap
      }}
    }}
  }}
  tim1 {{
    version = 1
    aggressive = yes
    remote_addrs = {gateway}
    proposals = aes256-sha1-modp1024
    vips = 0.0.0.0
    dpd_delay = 30s
    keyingtries = 1
    local-psk {{
      auth = psk
      id = keyid:{group}
    }}
    local-xauth {{
      auth = xauth
      xauth_id = {xauth_id}
    }}
    remote {{
      auth = psk
    }}
    children {{
      tim1 {{
        remote_ts = 0.0.0.0/0
        esp_proposals = aes192-sha1
      }}
    }}
  }}
}}
secrets {{
  ike-tim1 {{
    secret = {_swanctl_secret(psk)}
  }}
  xauth-tim1 {{
    id = {xauth_id}
    secret = {_swanctl_secret(otp)}
  }}
}}
"""


def _last_line(out):
    lines = [line.strip() for line in out.splitlines() if line.strip() and not line.startswith("plugin ")]
    return lines[-1] if lines else "nessun messaggio"


def _log_lines(source, out):
    for line in out.splitlines():
        if line.strip() and not line.startswith("plugin "):
            log.info("%s: %s", source, line.strip())


def _when(text):
    try:
        return email.utils.parsedate_to_datetime(text.strip()).timestamp()
    except (TypeError, ValueError):
        return None
