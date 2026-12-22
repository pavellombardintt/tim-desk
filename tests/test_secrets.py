from tim_desk.messages import msg

ORIGIN = "http://127.0.0.1:8479"
POST = {"Origin": ORIGIN}


def _secret(r, name):
    return next(s for s in r.json()["secrets"] if s["name"] == name)


async def test_a_network_secret_set_from_the_page_shows_when_it_was_set_but_not_its_value(desk):
    async with desk.unlocked_browser() as browser:
        before = await browser.get("/api/secrets")
        desk.clock.advance(10)
        r = await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
        after = await browser.get("/api/secrets")

    assert _secret(before, "PSK_1_LIVELLO")["values"] == [
        {"environment": None, "set": False, "missing": True, "set_at": None, "last_used": None, "last_rejected": None}
    ]
    assert r.status_code == 200
    psk = _secret(after, "PSK_1_LIVELLO")
    assert psk["purpose"] == msg("secret_purpose.PSK_1_LIVELLO")
    assert psk["network"] is True
    assert psk["values"] == [
        {
            "environment": None, "set": True, "missing": False, "set_at": desk.clock.now(), "last_used": None,
            "last_rejected": None,
        }
    ]  # fmt: skip
    assert "psk-di-prova" not in after.text


async def test_a_secret_has_one_value_per_environment_and_the_eye_shows_each_without_an_event(desk):
    async with desk.unlocked_browser() as browser:
        await browser.put(
            "/api/secrets/CLIENT_SECRET_MAILBOT",
            json={"environment": "collaudo", "value": "segreto-evo", "purpose": "client secret di Mailbot"},
            headers=POST,
        )
        await browser.put(
            "/api/secrets/CLIENT_SECRET_MAILBOT", json={"environment": "produzione", "value": "segreto-green"}, headers=POST
        )
        rows_before = (await browser.get("/api/activity")).json()["rows"]
        evo = await browser.post(
            "/api/secrets/CLIENT_SECRET_MAILBOT/reveal", json={"environment": "collaudo"}, headers=POST
        )
        green = await browser.post(
            "/api/secrets/CLIENT_SECRET_MAILBOT/reveal", json={"environment": "produzione"}, headers=POST
        )
        rows_after = (await browser.get("/api/activity")).json()["rows"]
        listed = _secret(await browser.get("/api/secrets"), "CLIENT_SECRET_MAILBOT")

    assert evo.json() == {"value": "segreto-evo"}
    assert green.json() == {"value": "segreto-green"}
    assert rows_after == rows_before
    assert listed["purpose"] == "client secret di Mailbot"
    assert listed["mandatory"] is False
    assert [(v["environment"], v["set"], v["missing"]) for v in listed["values"]] == [
        ("collaudo", True, False),
        ("produzione", True, False),
    ]
    assert [r["message"] for r in rows_before[-2:]] == [
        msg("secret_set_env", name="CLIENT_SECRET_MAILBOT", environment="collaudo"),
        msg("secret_set_env", name="CLIENT_SECRET_MAILBOT", environment="produzione"),
    ]


async def test_cambia_replaces_a_value_and_cancella_leaves_a_mandatory_secret_da_impostare(desk):
    url = "/api/secrets/KIBANA_API_KEY"
    async with desk.unlocked_browser() as browser:
        await browser.put(url, json={"environment": "collaudo", "value": "chiave-vecchia"}, headers=POST)
        desk.clock.advance(60)
        await browser.put(url, json={"environment": "collaudo", "value": "chiave-nuova"}, headers=POST)
        changed = _secret(await browser.get("/api/secrets"), "KIBANA_API_KEY")
        revealed = await browser.post(f"{url}/reveal", json={"environment": "collaudo"}, headers=POST)
        deleted = await browser.delete(f"{url}?environment=collaudo", headers=POST)
        after = _secret(await browser.get("/api/secrets"), "KIBANA_API_KEY")
        gone = await browser.post(f"{url}/reveal", json={"environment": "collaudo"}, headers=POST)
        rows = (await browser.get("/api/activity")).json()["rows"]

    assert changed["values"][0]["set_at"] == desk.clock.now()
    assert revealed.json() == {"value": "chiave-nuova"}
    assert deleted.status_code == 200
    assert after["values"] == [
        {
            "environment": "collaudo", "set": False, "missing": True, "set_at": None, "last_used": None,
            "last_rejected": None,
        }
    ]  # fmt: skip
    assert gone.status_code == 404
    assert [r["message"] for r in rows[-3:]] == [
        msg("secret_set_env", name="KIBANA_API_KEY", environment="collaudo"),
        msg("secret_changed_env", name="KIBANA_API_KEY", environment="collaudo"),
        msg("secret_deleted_env", name="KIBANA_API_KEY", environment="collaudo"),
    ]
    assert "chiave-" not in str(rows)


async def test_cancella_of_the_last_value_of_an_added_secret_removes_it(desk):
    url = "/api/secrets/TOKEN_DI_PROVA"
    async with desk.unlocked_browser() as browser:
        await browser.put(url, json={"environment": "collaudo", "value": "x", "purpose": "prova"}, headers=POST)
        await browser.delete(f"{url}?environment=collaudo", headers=POST)
        names = [s["name"] for s in (await browser.get("/api/secrets")).json()["secrets"]]

    assert names == ["PSK_1_LIVELLO", "PASSWORD_2_LIVELLO", "KIBANA_API_KEY", "PASSWORD_TIM"]


async def test_secret_values_come_only_from_the_page_with_its_key(desk):
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
    reveal = ("/api/secrets/PSK_1_LIVELLO/reveal", {"environment": None})

    async with desk.new_browser() as stranger:
        no_key = await stranger.post(reveal[0], json=reveal[1], headers=POST)
    lanes = [
        await lane.post(reveal[0], json=reveal[1], headers=POST) for lane in (desk.agent_lane, desk.user_lane)
    ] + [await lane.get("/api/secrets") for lane in (desk.agent_lane, desk.user_lane)]

    assert no_key.status_code == 403
    # The agent lane refuses a request with an Origin before anything else.
    assert [r.status_code for r in lanes] == [403, 404, 404, 404]
    assert not any("psk-di-prova" in r.text for r in [no_key, *lanes])


async def test_regenerate_and_the_desk_secrets_share_their_file_without_losing_each_other(desk):
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
        await browser.post("/api/page-key/regenerate", headers=POST)
        await browser.put("/api/secrets/PASSWORD_2_LIVELLO", json={"value": "password-di-prova"}, headers=POST)
    async with desk.unlocked_browser() as browser:
        psk = await browser.post("/api/secrets/PSK_1_LIVELLO/reveal", json={}, headers=POST)

    assert psk.json() == {"value": "psk-di-prova"}
