import asyncio
import logging

import httpx

from tim_desk.levels import KilledSession, Level2Rejected, Level2Up, LevelFailed, XauthRejected

ORIGIN = "http://127.0.0.1:8479"
POST = {"Origin": ORIGIN}
SHARED = {
    "level1": {"gateway": "vpn.example.test", "group": "GRUPPO", "user_domain": "DOMINIO"},
    "level2": {"server": "10.1.2.3", "pins": ["pin-sha256:abc="]},
}
XAUTH_REJECTED = (
    "Il 1° livello ha rifiutato il login: OTP sbagliata, oppure il tuo utente è già collegato da un'altra parte "
    "(per esempio con FortiClient)."
)


async def _configure(browser, shared=SHARED, psk="psk-di-prova", password="password-salvata"):
    await browser.put("/api/config", json={"shared": shared, "personal": {"matricola": "u000001"}}, headers=POST)
    if psk:
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": psk}, headers=POST)
    if password:
        await browser.put("/api/secrets/PASSWORD_2_LIVELLO", json={"value": password}, headers=POST)


async def _post(browser, path, body=None):
    r = await browser.post(f"/api/connection/{path}", json=body or {}, headers=POST)
    assert r.status_code == 200, r.text
    return r.json()


def _states(connection):
    return {k: v["state"] for k, v in connection["levels"].items()}


async def _registro(browser):
    return [r["text"] for r in (await browser.get("/api/registro")).json()["rows"]]


async def test_connetti_asks_the_missing_psk_then_the_otp_of_each_level_then_the_gcloud_code(desk):
    async with desk.unlocked_browser() as browser:
        await _configure(browser, psk=None)
        first = await _post(browser, "connect")
        after_psk = await _post(browser, "step", {"psk": "psk-nuova"})
        desk.clock.advance(5)
        after_otp1 = await _post(browser, "step", {"otp": "111111"})
        desk.clock.advance(5)
        after_otp2 = await _post(browser, "step", {"otp": "222222"})
        after_code = await _post(browser, "step", {"code": "4/codice"})
        desk.clock.advance(60)
        later = (await browser.get("/api/connection")).json()
        psk = (await browser.post("/api/secrets/PSK_1_LIVELLO/reveal", json={}, headers=POST)).json()
        rows = await _registro(browser)

    assert first["step"] == {"name": "psk"}
    assert after_psk["step"] == {"name": "otp1"}
    assert after_otp1["step"] == {"name": "level2", "password": False}
    assert _states(after_otp1) == {"level1": "up", "level2": "down", "gcloud": "down"}
    assert after_otp2["step"] == {"name": "gcloud", "url": desk.levels.gcloud_url}
    assert after_code["step"] is None
    assert _states(after_code) == {"level1": "up", "level2": "up", "gcloud": "up"}
    assert later["levels"]["level1"]["since"] == desk.clock.now() - 65
    assert later["levels"]["level2"]["since"] == desk.clock.now() - 60
    assert later["levels"]["gcloud"]["account"] == "utente@example.test"
    assert psk == {"value": "psk-nuova"}
    assert desk.levels.calls[0] == (
        "level1_up",
        {
            "gateway": "vpn.example.test", "group": "GRUPPO", "domain": "DOMINIO", "user": "u000001",
            "psk": "psk-nuova", "otp": "111111",
        },
    )  # fmt: skip
    assert desk.levels.calls[1] == (
        "level2_up",
        {
            "server": "10.1.2.3", "pins": ["pin-sha256:abc="], "user": "U000001", "password": "password-salvata",
            "otp": "222222",
        },
    )  # fmt: skip
    assert desk.levels.calls[-1] == ("gcloud_login_finish", {"code": "4/codice"})
    assert "Segreto PSK_1_LIVELLO impostato" in rows
    assert rows[-3:] == ["1° livello su (10.200.0.7)", "2° livello su (Ivanti)", "gcloud: login fatto come utente@example.test"]


async def test_a_rejected_2nd_level_password_is_asked_again_and_saved_only_once_accepted(desk):
    desk.levels.level2.extend([Level2Rejected("Authentication failure", password=True), Level2Up()])
    async with desk.unlocked_browser() as browser:
        await _configure(browser, password="password-vecchia")
        await _post(browser, "connect")
        await _post(browser, "step", {"otp": "111111"})
        desk.clock.advance(5)
        rejected = await _post(browser, "step", {"otp": "222222"})
        secret = next(s for s in (await browser.get("/api/secrets")).json()["secrets"] if s["name"] == "PASSWORD_2_LIVELLO")
        accepted = await _post(browser, "step", {"otp": "333333", "password": "password-nuova"})
        saved = await browser.post("/api/secrets/PASSWORD_2_LIVELLO/reveal", json={}, headers=POST)
        rows = await _registro(browser)

    assert rejected["step"] == {"name": "level2", "password": True}
    assert rejected["error"] == "Il 2° livello ha rifiutato la password: riscrivila, con una nuova OTP."
    assert _states(rejected)["level2"] == "down"
    assert secret["values"][0]["last_rejected"] == desk.clock.now()
    assert [s["password"] for n, s in desk.levels.calls if n == "level2_up"] == ["password-vecchia", "password-nuova"]
    assert _states(accepted)["level2"] == "up"
    assert accepted["error"] is None
    assert saved.json() == {"value": "password-nuova"}
    assert "2° livello: password rifiutata" in rows
    assert rows.index("Segreto PASSWORD_2_LIVELLO cambiato") > rows.index("2° livello: password rifiutata")
    assert "password-vecchia" not in str(rows) and "password-nuova" not in str(rows)


async def test_a_rejected_otp_on_the_2nd_level_keeps_the_saved_password(desk):
    desk.levels.level2.append(Level2Rejected("Authentication failure", password=False))
    async with desk.unlocked_browser() as browser:
        await _configure(browser)
        await _post(browser, "connect")
        await _post(browser, "step", {"otp": "111111"})
        rejected = await _post(browser, "step", {"otp": "222222"})
        accepted = await _post(browser, "step", {"otp": "333333"})
        rows = await _registro(browser)

    assert rejected["step"] == {"name": "level2", "password": False}
    assert rejected["error"] == "Il 2° livello ha rifiutato l'OTP: scrivine una nuova."
    assert [s["password"] for n, s in desk.levels.calls if n == "level2_up"] == ["password-salvata"] * 2
    assert _states(accepted)["level2"] == "up"
    assert "2° livello: OTP rifiutata" in rows


async def test_a_1st_level_rejected_at_xauth_stops_at_the_first_rejection(desk):
    desk.levels.level1.append(XauthRejected("XAuth authentication failed"))
    async with desk.unlocked_browser() as browser:
        await _configure(browser)
        await _post(browser, "connect")
        rejected = await _post(browser, "step", {"otp": "111111"})
        no_step = await browser.post("/api/connection/step", json={"otp": "222222"}, headers=POST)
        rows = await _registro(browser)

    assert rejected["error"] == XAUTH_REJECTED
    assert rejected["step"] is None
    assert _states(rejected) == {"level1": "down", "level2": "down", "gcloud": "down"}
    assert desk.levels.names() == ["level1_up"]
    assert no_step.status_code == 400
    assert rows[-1] == "1° livello: login rifiutato all'XAuth"


async def test_a_2nd_level_session_left_on_the_server_is_killed_with_a_registro_line(desk):
    async with desk.unlocked_browser() as browser:
        await _configure(browser)
        desk.levels.level2.append(Level2Up(killed=KilledSession("10.9.8.7", desk.clock.now() - 2 * 3600 - 300)))
        await _post(browser, "connect")
        await _post(browser, "step", {"otp": "111111"})
        up = await _post(browser, "step", {"otp": "222222"})
        rows = await _registro(browser)

    assert _states(up)["level2"] == "up"
    assert rows[-1] == "2° livello: uccisa la sessione rimasta sul server (aperta 2 h 5 min fa, da 10.9.8.7)"


async def _connected(browser):
    await _configure(browser)
    await _post(browser, "connect")
    await _post(browser, "step", {"otp": "111111"})
    await _post(browser, "step", {"otp": "222222"})
    return await _post(browser, "step", {"code": "4/codice"})


async def test_the_gcloud_login_can_be_skipped(desk):
    async with desk.unlocked_browser() as browser:
        await _configure(browser)
        await _post(browser, "connect")
        await _post(browser, "step", {"otp": "111111"})
        await _post(browser, "step", {"otp": "222222"})
        skipped = await _post(browser, "step", {"skip": True})

    assert skipped["step"] is None
    assert _states(skipped) == {"level1": "up", "level2": "up", "gcloud": "down"}
    assert desk.levels.names()[-1] == "gcloud_login_cancel"


async def test_the_gcloud_check_marks_an_expired_login_and_ricollega_asks_a_new_google_link(desk):
    async with desk.unlocked_browser() as browser:
        await _connected(browser)
        desk.levels.tokens.append(LevelFailed("Reauthentication failed"))
        watch = asyncio.create_task(desk.watch_gcloud(every=0))
        try:
            while (expired := (await browser.get("/api/connection")).json())["levels"]["gcloud"]["state"] == "up":
                await asyncio.sleep(0)
        finally:
            watch.cancel()
        desk.levels.calls.clear()
        again = await _post(browser, "connect")
        up = await _post(browser, "step", {"code": "4/nuovo"})
        rows = await _registro(browser)

    assert expired["levels"]["gcloud"]["state"] == "expired"
    assert "gcloud: login scaduto (Reauthentication failed)" in rows
    assert again["step"] == {"name": "gcloud", "url": desk.levels.gcloud_url}
    assert _states(up) == {"level1": "up", "level2": "up", "gcloud": "up"}
    assert desk.levels.names() == ["gcloud_login_start", "gcloud_login_finish"]


async def test_scollega_logs_off_gcloud_with_the_2nd_level_then_closes_the_1st(desk):
    async with desk.unlocked_browser() as browser:
        await _connected(browser)
        desk.levels.calls.clear()
        closed = await _post(browser, "close")
        rows = await _registro(browser)

    assert desk.levels.calls == [
        ("level2_down", {}), ("gcloud_logout", {"https_proxy": None, "revoke": True}), ("level1_down", {}),
    ]  # fmt: skip
    assert _states(closed) == {"level1": "down", "level2": "down", "gcloud": "down"}
    assert rows[-3:] == ["2° livello giù (Scollega)", "gcloud: logout (Scollega)", "1° livello giù (Scollega)"]


async def test_scollega_on_the_2nd_level_leaves_gcloud_logged_in_and_connetti_asks_only_its_otp(desk):
    async with desk.unlocked_browser() as browser:
        await _connected(browser)
        desk.levels.calls.clear()
        closed = await _post(browser, "close", {"step": "level2"})
        again = await _post(browser, "connect")
        up = await _post(browser, "step", {"otp": "333333"})
        rows = await _registro(browser)

    assert _states(closed) == {"level1": "up", "level2": "down", "gcloud": "up"}
    assert again["step"] == {"name": "level2", "password": False}
    assert up["step"] is None
    assert _states(up) == {"level1": "up", "level2": "up", "gcloud": "up"}
    assert desk.levels.names() == ["level2_down", "level2_up"]
    assert "2° livello giù (Scollega)" in rows


async def test_scollega_on_the_1st_level_closes_the_2nd_too_and_leaves_gcloud_logged_in(desk):
    async with desk.unlocked_browser() as browser:
        await _connected(browser)
        desk.levels.calls.clear()
        closed = await _post(browser, "close", {"step": "level1"})

    assert desk.levels.names() == ["level2_down", "level1_down"]
    assert _states(closed) == {"level1": "down", "level2": "down", "gcloud": "up"}


async def test_scollega_on_gcloud_logs_it_off_and_leaves_the_levels_up(desk):
    async with desk.unlocked_browser() as browser:
        await _connected(browser)
        desk.levels.calls.clear()
        closed = await _post(browser, "close", {"step": "gcloud"})
        again = await _post(browser, "connect")
        rows = await _registro(browser)

    assert desk.levels.calls[0] == ("gcloud_logout", {"https_proxy": None, "revoke": True})
    assert _states(closed) == {"level1": "up", "level2": "up", "gcloud": "down"}
    assert again["step"] == {"name": "gcloud", "url": desk.levels.gcloud_url}
    assert "gcloud: logout (Scollega)" in rows


async def test_without_the_1st_level_the_gcloud_logout_only_deletes_the_credentials_in_the_desk(desk):
    async with desk.unlocked_browser() as browser:
        await _connected(browser)
        await _post(browser, "close", {"step": "level1"})
        desk.levels.calls.clear()
        closed = await _post(browser, "close", {"step": "gcloud"})
        rows = await _registro(browser)

    assert desk.levels.calls == [("gcloud_logout", {"https_proxy": None, "revoke": False})]
    assert _states(closed)["gcloud"] == "down"
    assert rows[-1] == "gcloud: logout (Scollega), credenziali cancellate solo nel Desk: revoca non arrivata a Google"


async def test_scollega_on_a_step_that_is_not_up_does_nothing(desk):
    async with desk.unlocked_browser() as browser:
        await _configure(browser)
        await _post(browser, "connect")
        await _post(browser, "step", {"otp": "111111"})
        desk.levels.calls.clear()
        r = await browser.post("/api/connection/close", json={"step": "level2"}, headers=POST)

    assert r.status_code == 400
    assert r.json()["error"] == "Niente da scollegare: il 2° livello non è su"
    assert desk.levels.calls == []


async def test_stopping_the_desk_logs_off_gcloud_and_the_2nd_level_then_closes_the_1st(desk):
    async with desk.unlocked_browser() as browser:
        await _connected(browser)
    desk.levels.calls.clear()

    await desk.stop()

    assert desk.levels.names() == ["level2_down", "gcloud_logout", "level1_down"]


async def test_connetti_says_what_is_missing_in_the_configuration(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.post("/api/connection/connect", headers=POST)

    assert r.status_code == 400
    assert r.json()["error"] == (
        "Per collegarti manca in Configurazione: 1° livello · Gateway, 1° livello · Gruppo, 2° livello · Server, "
        "2° livello · Pin del certificato, Personale · Matricola"
    )
    assert desk.levels.calls == []


async def test_an_open_page_is_told_each_change_of_the_levels(desk):
    async with desk.unlocked_browser() as browser:
        await _configure(browser)
        async with desk.event_stream(browser) as stream:
            await stream.next()
            await _post(browser, "connect")
            await _post(browser, "step", {"otp": "111111"})
            seen = []
            while not seen or seen[-1]["levels"]["level1"]["state"] != "up":
                event, data = await stream.next()
                if event == "collegamento":
                    seen.append(data)

    assert [s["levels"]["level1"]["state"] for s in seen] == ["down", "connecting", "up"]
    assert [s["step"] for s in seen] == [{"name": "otp1"}, {"name": "otp1"}, {"name": "level2", "password": False}]


async def test_the_page_shows_the_lines_of_the_levels_programs_with_the_secrets_masked(desk):
    programs = logging.getLogger("tim_desk.levels")
    async with desk.unlocked_browser() as browser:
        await _configure(browser)
        async with desk.event_stream(browser) as stream:
            await stream.next()
            programs.info("openconnect: SSL negotiation with %s", "10.1.2.3")
            programs.warning("openconnect: login with password-salvata timed out")
            streamed = []
            while len(streamed) < 2:
                event, data = await stream.next()
                if event == "levels-log":
                    streamed.append(data)
        lines = (await browser.get("/api/connection/log")).json()["lines"]

    assert [(line["level"], line["text"]) for line in lines] == [
        ("info", "openconnect: SSL negotiation with 10.1.2.3"),
        ("warn", "openconnect: login with {{secret:PASSWORD_2_LIVELLO}} timed out"),
    ]
    assert streamed == lines


PAC = """function FindProxyForURL(url, host) {
  if (myIpAddress() == "10.200.0.7" && shExpMatch(host, "*.googleapis.com")) return "PROXY proxy.example.test:8080; DIRECT";
  return "DIRECT";
}"""


async def test_the_corporate_pac_is_downloaded_at_connetti_and_picks_the_proxy_of_the_gcloud_login(desk):
    asked = []
    desk.upstreams.add("pac.example.test", lambda r: asked.append(str(r.url)) or httpx.Response(200, text=PAC))
    async with desk.unlocked_browser() as browser:
        await _configure(browser, shared={**SHARED, "pac_url": "http://pac.example.test:8080/tpac.pac"})
        await _post(browser, "connect")
        await _post(browser, "step", {"otp": "111111"})
        await _post(browser, "step", {"otp": "222222"})
        state = (await browser.get("/api/connection")).json()
        rows = await _registro(browser)

    assert asked == ["http://pac.example.test:8080/tpac.pac"]
    assert dict(desk.levels.calls)["gcloud_login_start"] == {"https_proxy": "http://proxy.example.test:8080"}
    assert state["pac"] == {"at": desk.clock.now(), "error": None}
    assert "PAC aziendale scaricato" in rows


async def test_a_pac_that_cannot_be_downloaded_does_not_stop_connetti(desk):
    async with desk.unlocked_browser() as browser:
        await _configure(browser, shared={**SHARED, "pac_url": "http://pac.example.test:8080/tpac.pac"})
        await _post(browser, "connect")
        up = await _post(browser, "step", {"otp": "111111"})
        rows = await _registro(browser)

    assert up["step"] == {"name": "level2", "password": False}
    assert up["pac"]["at"] is None
    assert up["pac"]["error"].startswith("non scaricato")
    assert rows[-1].startswith("PAC aziendale non scaricato da http://pac.example.test:8080/tpac.pac: ")
