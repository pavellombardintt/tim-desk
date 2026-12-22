import base64

import httpx

from tim_desk.configuration import FIELDS_BY_PATH
from tim_desk.levels import Level2Rejected, LevelFailed, XauthRejected
from tim_desk.messages import msg

ORIGIN = "http://127.0.0.1:8479"
POST = {"Origin": ORIGIN}
SHARED = {
    "level1": {"gateway": "vpn.example.test", "group": "GRUPPO", "user_domain": "DOMINIO"},
    "level2": {"server": "10.1.2.3", "pins": ["pin-sha256:abc="]},
}
STEPS = [
    "benvenuto", "condivisa", "matricola", "psk", "level1", "level2", "gcloud", "kibana_collaudo",
    "kibana_produzione", "client", "riepilogo",
]  # fmt: skip


async def _setup(browser):
    r = await browser.get("/api/setup")
    assert r.status_code == 200, r.text
    return r.json()


def _states(setup):
    return {s["name"]: s["state"] for s in setup["steps"]}


def _step(setup, name):
    return next(s for s in setup["steps"] if s["name"] == name)


def _levels(connection):
    return {k: v["state"] for k, v in connection["levels"].items()}


async def _post(browser, path, body=None, status=200):
    r = await browser.post(f"/api/setup/{path}", json=body or {}, headers=POST)
    assert r.status_code == status, r.text
    return r.json()


async def _ready_for_level1(browser):
    await browser.put("/api/config", json={"shared": SHARED, "personal": {"matricola": "u000001"}}, headers=POST)
    await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)


async def test_a_first_page_open_shows_the_guided_setup_from_the_welcome(desk):
    async with desk.unlocked_browser() as browser:
        setup = await _setup(browser)

    assert setup["open"] is True
    assert setup["completed"] is None
    assert setup["resume"] == "benvenuto"
    assert [s["name"] for s in setup["steps"]] == STEPS
    assert [s["name"] for s in setup["steps"] if s["mandatory"]] == [
        "condivisa", "matricola", "psk", "level1", "level2"
    ]  # fmt: skip
    assert setup["missing"] == [
        FIELDS_BY_PATH["shared.level1.gateway"].message,
        FIELDS_BY_PATH["shared.level1.group"].message,
        FIELDS_BY_PATH["shared.level2.server"].message,
        FIELDS_BY_PATH["shared.level2.pins"].message,
        FIELDS_BY_PATH["personal.matricola"].message,
        msg("secret_missing_ref", name="PSK_1_LIVELLO"),
        msg("secret_missing_ref", name="PASSWORD_2_LIVELLO"),
    ]


async def test_each_saved_step_moves_the_resume_to_the_first_step_not_done(desk):
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/config", json={"shared": SHARED}, headers=POST)
        after_shared = await _setup(browser)
        await browser.put("/api/config", json={"personal": {"matricola": "u000001"}}, headers=POST)
        after_matricola = await _setup(browser)
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
        after_psk = await _setup(browser)
    async with desk.unlocked_browser() as reopened:
        again = await _setup(reopened)

    assert after_shared["resume"] == "matricola"
    assert after_matricola["resume"] == "psk"
    assert after_psk["resume"] == "level1"
    assert again == after_psk
    assert _states(again) == {
        "benvenuto": "done", "condivisa": "done", "matricola": "done", "psk": "done", "level1": "todo",
        "level2": "todo", "gcloud": "todo", "kibana_collaudo": "todo", "kibana_produzione": "todo",
        "client": "todo", "riepilogo": "todo",
    }  # fmt: skip


async def test_a_gateway_that_does_not_resolve_says_so_and_asks_no_otp(desk):
    desk.levels.level1_checks.append(LevelFailed("levels_dns_failed", gateway="vpn.example.test", detail="NXDOMAIN"))
    async with desk.unlocked_browser() as browser:
        await _ready_for_level1(browser)
        failed = await _post(browser, "level1/check")
        refused = await _post(browser, "level1/login", {"otp": "111111"}, status=400)

    assert failed["error"] == msg(
        "setup_check_failed",
        level=msg("level.level1"),
        detail=msg("levels_dns_failed", gateway="vpn.example.test", detail="NXDOMAIN"),
    )
    assert _step(failed, "level1")["free_check"] is False
    assert refused["error"] == msg("setup_free_check_first", level=msg("level.level1"))
    assert desk.levels.calls == [("level1_check", {"gateway": "vpn.example.test"})]


async def test_once_the_gateway_resolves_the_otp_brings_the_1st_level_up(desk):
    async with desk.unlocked_browser() as browser:
        await _ready_for_level1(browser)
        checked = await _post(browser, "level1/check")
        up = await _post(browser, "level1/login", {"otp": "111111"})

    assert checked["error"] is None
    assert _step(checked, "level1")["free_check"] is True
    assert up["error"] is None
    assert _states(up)["level1"] == "done"
    assert up["resume"] == "level2"
    assert desk.levels.names() == ["level1_check", "level1_up"]


async def test_a_rejection_at_xauth_stays_on_the_step_and_a_new_otp_retries_without_a_new_check(desk):
    desk.levels.level1.append(XauthRejected("XAuth authentication failed"))
    async with desk.unlocked_browser() as browser:
        await _ready_for_level1(browser)
        await _post(browser, "level1/check")
        rejected = await _post(browser, "level1/login", {"otp": "111111"})
        retried = await _post(browser, "level1/login", {"otp": "222222"})

    assert rejected["error"] == msg("connection_xauth_rejected")
    assert _states(rejected)["level1"] == "todo"
    assert _step(rejected, "level1")["free_check"] is True
    assert _states(retried)["level1"] == "done"
    assert desk.levels.names() == ["level1_check", "level1_up", "level1_up"]


async def _level1_up(browser):
    await _ready_for_level1(browser)
    await _post(browser, "level1/check")
    await _post(browser, "level1/login", {"otp": "111111"})


async def test_a_2nd_level_server_that_does_not_answer_on_443_asks_no_otp(desk):
    desk.levels.level2_checks.append(LevelFailed("levels_port443_failed", server="10.1.2.3", detail="refused"))
    async with desk.unlocked_browser() as browser:
        await _level1_up(browser)
        failed = await _post(browser, "level2/check")
        refused = await _post(browser, "level2/login", {"otp": "222222", "password": "pw"}, status=400)

    assert failed["error"] == msg(
        "setup_check_failed",
        level=msg("level.level2"),
        detail=msg("levels_port443_failed", server="10.1.2.3", detail="refused"),
    )
    assert _step(failed, "level2")["free_check"] is False
    assert refused["error"] == msg("setup_free_check_first", level=msg("level.level2"))
    assert desk.levels.names()[-1] == "level2_check"
    assert ("level2_check", {"server": "10.1.2.3"}) in desk.levels.calls


WITHOUT_PINS = {**SHARED, "level2": {"server": "10.1.2.3"}}


async def test_without_pins_the_1st_level_comes_up_and_the_2nd_level_check_shows_the_servers_pin_to_confirm(desk):
    desk.levels.server_pin = "pin-sha256:visto="
    async with desk.unlocked_browser() as browser:
        await browser.put(
            "/api/config", json={"shared": WITHOUT_PINS, "personal": {"matricola": "u000001"}}, headers=POST
        )
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
        shared_done = await _setup(browser)
        await _post(browser, "level1/check")
        level1 = await _post(browser, "level1/login", {"otp": "111111"})
        checked = await _post(browser, "level2/check")
        unconfirmed = await _post(browser, "level2/login", {"otp": "222222", "password": "pw"}, status=400)
        await browser.put("/api/config", json={"shared": {"level2": {"pins": ["pin-sha256:visto="]}}}, headers=POST)
        confirmed = await _setup(browser)
        up = await _post(browser, "level2/login", {"otp": "222222", "password": "pw"})

    assert _states(shared_done)["condivisa"] == "done"
    assert _states(level1)["level1"] == "done"
    assert _step(checked, "level2")["free_check"] is True
    assert _step(checked, "level2")["server_pin"] == "pin-sha256:visto="
    assert _step(checked, "level2")["pin_trusted"] is False
    assert unconfirmed["error"] == msg("setup_confirm_pin_first")
    assert _step(confirmed, "level2")["pin_trusted"] is True
    assert _states(up)["level2"] == "done"
    assert dict(desk.levels.calls)["level2_up"]["pins"] == ["pin-sha256:visto="]


async def test_a_server_pin_other_than_the_saved_one_is_not_trusted(desk):
    desk.levels.server_pin = "pin-sha256:diverso="
    async with desk.unlocked_browser() as browser:
        await _level1_up(browser)
        checked = await _post(browser, "level2/check")

    assert _step(checked, "level2")["server_pin"] == "pin-sha256:diverso="
    assert _step(checked, "level2")["pin_trusted"] is False
    assert _step(checked, "level2")["saved_pins"] == ["pin-sha256:abc="]


async def _levels_up(browser):
    await _level1_up(browser)
    await _post(browser, "level2/check")
    await _post(browser, "level2/login", {"otp": "222222", "password": "giusta"})


async def test_rejected_2nd_level_password_and_otp_stay_on_the_step_and_the_password_is_saved_once_accepted(desk):
    desk.levels.level2.extend([
        Level2Rejected("Authentication failure", password=True),
        Level2Rejected("Authentication failure", password=False),
    ])  # fmt: skip
    async with desk.unlocked_browser() as browser:
        await _level1_up(browser)
        await _post(browser, "level2/check")
        bad_password = await _post(browser, "level2/login", {"otp": "222222", "password": "sbagliata"})
        unsaved = await browser.post("/api/secrets/PASSWORD_2_LIVELLO/reveal", json={}, headers=POST)
        bad_otp = await _post(browser, "level2/login", {"otp": "333333", "password": "giusta"})
        up = await _post(browser, "level2/login", {"otp": "444444", "password": "giusta"})
        saved = await browser.post("/api/secrets/PASSWORD_2_LIVELLO/reveal", json={}, headers=POST)

    assert bad_password["error"] == msg("connection_level2_password_rejected")
    assert unsaved.status_code == 404
    assert bad_otp["error"] == msg("connection_level2_otp_rejected")
    assert _states(bad_otp)["level2"] == "todo"
    assert up["error"] is None
    assert _states(up)["level2"] == "done"
    assert up["resume"] == "gcloud"
    assert saved.json() == {"value": "giusta"}
    assert desk.levels.names().count("level2_check") == 1


async def test_changing_a_checked_levels_data_makes_it_redo_and_continue_closes_the_levels_first(desk):
    async with desk.unlocked_browser() as browser:
        await _levels_up(browser)
        await browser.put("/api/config", json={"shared": SHARED, "personal": {"matricola": "u000001"}}, headers=POST)
        unchanged = await _setup(browser)
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-nuova"}, headers=POST)
        changed = await _setup(browser)
        desk.levels.calls.clear()
        checked = await _post(browser, "level1/check")
        connection = (await browser.get("/api/connection")).json()

    assert _states(unchanged)["level1"] == _states(unchanged)["level2"] == "done"
    assert _states(changed)["level1"] == "redo"
    assert changed["resume"] == "level1"
    assert desk.levels.names() == ["gcloud_login_cancel", "level2_down", "level1_down", "level1_check"]
    assert _states(checked)["level1"] == _states(checked)["level2"] == "todo"
    assert _levels(connection) == {"level1": "down", "level2": "down", "gcloud": "down"}


async def test_changing_only_the_2nd_levels_data_closes_only_the_2nd_level(desk):
    async with desk.unlocked_browser() as browser:
        await _levels_up(browser)
        await browser.put("/api/secrets/PASSWORD_2_LIVELLO", json={"value": "un'altra"}, headers=POST)
        changed = await _setup(browser)
        desk.levels.calls.clear()
        await _post(browser, "level2/check")

    assert _states(changed)["level1"] == "done"
    assert _states(changed)["level2"] == "redo"
    assert desk.levels.names() == ["gcloud_login_cancel", "level2_down", "level2_check"]


async def test_the_optional_steps_can_be_skipped_and_the_end_leaves_the_levels_up_with_the_completed_mark(desk):
    async with desk.unlocked_browser() as browser:
        early = await _post(browser, "complete", status=400)
        await _levels_up(browser)
        await browser.post("/api/connection/step", json={"skip": True}, headers=POST)
        summary = await _setup(browser)
        done = await _post(browser, "complete")
        await browser.put("/api/config", json={"personal": {"chat_model": "un-modello"}}, headers=POST)
        await browser.post("/api/config/import", json={"shared": SHARED}, headers=POST)
        connection = (await browser.get("/api/connection")).json()
        rows = [r["message"] for r in (await browser.get("/api/activity")).json()["rows"]]
    async with desk.unlocked_browser() as reopened:
        later = await _setup(reopened)

    assert early["error"]["code"] == "setup_incomplete"
    assert summary["resume"] == "gcloud"
    assert {k: v for k, v in _states(summary).items() if v != "done"} == {
        "gcloud": "todo", "kibana_collaudo": "todo", "kibana_produzione": "todo", "client": "todo",
        "riepilogo": "todo",
    }  # fmt: skip
    assert done["completed"] == desk.clock.now()
    assert done["open"] is False
    assert later["open"] is False
    assert later["completed"] == done["completed"]
    assert _levels(connection) == {"level1": "up", "level2": "up", "gcloud": "down"}
    assert "level1_down" not in desk.levels.names() and "level2_down" not in desk.levels.names()
    assert msg("setup_completed") in rows


async def test_with_the_mark_set_a_missing_psk_opens_the_guided_setup_again_from_its_step(desk):
    async with desk.unlocked_browser() as browser:
        await _levels_up(browser)
        await _post(browser, "complete")
        await browser.delete("/api/secrets/PSK_1_LIVELLO", headers=POST)
        lost = await _setup(browser)

    assert lost["open"] is True
    assert lost["completed"] is not None
    assert lost["missing"] == [msg("secret_missing_ref", name="PSK_1_LIVELLO")]
    assert lost["resume"] == "psk"


async def test_the_client_step_can_be_skipped_and_is_done_once_gitlab_or_a_cluster_is_set(desk):
    async with desk.unlocked_browser() as browser:
        first = await _setup(browser)
        await browser.put("/api/config", json={"shared": {"clients": {"gitlab": "gitlab.example.test"}}}, headers=POST)
        with_gitlab = await _setup(browser)
        clients = {"gitlab": "", "kube_clusters": ["collaudo=progetto-coll/europe-west4/cluster-coll"]}
        await browser.put("/api/config", json={"shared": {"clients": clients}}, headers=POST)
        with_cluster = await _setup(browser)

    assert _step(first, "client") == {
        "name": "client", "mandatory": False, "skippable": True, "state": "todo"
    }  # fmt: skip
    assert _states(with_gitlab)["client"] == "done"
    assert _states(with_cluster)["client"] == "done"


KIBANA_SHARED = {
    "environments": {
        "collaudo": {"kibana": "kibana-coll.example.test"},
        "produzione": {"kibana": "kibana-prod.example.test"},
    }
}


def _secret_value(secrets, name):
    return next(s for s in secrets.json()["secrets"] if s["name"] == name)["values"][0]


async def test_the_kibana_steps_test_the_secret_200_marks_its_use_and_401_its_rejection(desk):
    seen = {}

    def kibana(status):
        def handler(request):
            seen[request.url.host] = (str(request.url), request.headers["authorization"])
            return httpx.Response(status, json={})

        return handler

    desk.upstreams.add("kibana-coll.example.test", kibana(200))
    desk.upstreams.add("kibana-prod.example.test", kibana(401))
    async with desk.unlocked_browser() as browser:
        await browser.put(
            "/api/config", json={"shared": KIBANA_SHARED, "personal": {"matricola": "u000001"}}, headers=POST
        )
        await browser.put(
            "/api/secrets/KIBANA_API_KEY", json={"environment": "collaudo", "value": "chiave-evo"}, headers=POST
        )
        await browser.put(
            "/api/secrets/PASSWORD_TIM", json={"environment": "produzione", "value": "password-tim"}, headers=POST
        )
        desk.clock.advance(5)
        passed = await _post(browser, "kibana/collaudo")
        rejected = await _post(browser, "kibana/produzione")
        secrets = await browser.get("/api/secrets")
        rows = [r["message"] for r in (await browser.get("/api/activity")).json()["rows"]]

    assert passed["error"] is None
    assert _states(passed)["kibana_collaudo"] == "done"
    assert seen["kibana-coll.example.test"] == ("https://kibana-coll.example.test/api/status", "ApiKey chiave-evo")
    assert seen["kibana-prod.example.test"] == (
        "https://kibana-prod.example.test/api/status", "Basic " + base64.b64encode(b"u000001:password-tim").decode()
    )
    assert rejected["error"] == msg("setup_kibana_rejected", environment="produzione", secret="PASSWORD_TIM")
    assert _states(rejected)["kibana_produzione"] == "todo"
    assert _secret_value(secrets, "KIBANA_API_KEY")["last_used"] == desk.clock.now()
    assert _secret_value(secrets, "PASSWORD_TIM")["last_rejected"] == desk.clock.now()
    assert _secret_value(secrets, "PASSWORD_TIM")["last_used"] is None
    assert rows[-2:] == [
        msg("setup_kibana_ok", environment="collaudo"),
        msg("setup_kibana_rejected_activity", environment="produzione", secret="PASSWORD_TIM"),
    ]
    assert "chiave-evo" not in str(rows) and "password-tim" not in str(rows)
