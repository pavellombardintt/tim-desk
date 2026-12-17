ORIGIN = "http://127.0.0.1:8479"
POST = {"Origin": ORIGIN}

SHARED = {
    "level1": {
        "gateway": "vpn.example.test",
        "group": "GRUPPO",
        "user_domain": "DOMINIO",
        "domains": [".example.test"],
        "networks": ["10.0.0.0/8"],
    },
    "level2": {
        "server": "10.1.2.3",
        "pins": ["pin-sha256:abc="],
        "domains": [".gitlab.example.test"],
        "networks": ["10.32.0.0/16"],
    },
    "pac_url": "http://pac.example.test:8080/tpac.pac",
    "environments": {
        "collaudo": {"hosts": ["evo.example.test"], "kibana": "kibana-coll.example.test"},
        "produzione": {"hosts": ["green.example.test"], "kibana": "kibana-prod.example.test"},
    },
}
PERSONAL = {
    "matricola": "u000001",
    "postman_folders": ["C:\\postman"],
    "chat_folders": ["C:\\code"],
    "chat_model": "un-modello",
}


async def test_a_first_start_has_an_empty_configuration(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.get("/api/config")

    assert r.json()["shared"] == {
        "level1": {"gateway": "", "group": "", "user_domain": "", "domains": [], "networks": []},
        "level2": {"server": "", "pins": [], "domains": [], "networks": []},
        "pac_url": "",
        "environments": {"collaudo": {"hosts": [], "kibana": ""}, "produzione": {"hosts": [], "kibana": ""}},
    }
    assert r.json()["personal"] == {"matricola": "", "postman_folders": [], "chat_folders": [], "chat_model": ""}


async def test_accesso_saves_the_shared_and_personal_configuration_with_an_event_without_values(desk):
    async with desk.unlocked_browser() as browser:
        saved = await browser.put("/api/config", json={"shared": SHARED, "personal": PERSONAL}, headers=POST)
        desk.clock.advance(5)
        changed = await browser.put("/api/config", json={"personal": {"matricola": "u000002"}}, headers=POST)
        r = await browser.get("/api/config")
        rows = (await browser.get("/api/registro")).json()["rows"]

    assert saved.status_code == 200
    assert changed.status_code == 200
    assert r.json()["shared"] == SHARED
    assert r.json()["personal"] == {**PERSONAL, "matricola": "u000002"}
    assert rows[-1]["text"] == "Configurazione cambiata: Personale · Matricola"
    assert rows[-2]["text"].startswith("Configurazione cambiata: 1° livello · Gateway, 1° livello · Gruppo, ")
    assert not any(v in str(rows) for v in ("vpn.example.test", "u000001", "u000002", "10.1.2.3"))


async def test_a_network_that_is_not_an_address_range_is_refused_and_nothing_is_saved(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.put(
            "/api/config", json={"shared": {"level1": {"gateway": "x", "networks": ["10.0.0.0/33"]}}}, headers=POST
        )
        after = await browser.get("/api/config")

    assert r.status_code == 400
    assert "10.0.0.0/33" in r.json()["error"]
    assert after.json()["shared"]["level1"]["gateway"] == ""


async def test_esporta_per_un_collega_gives_only_the_shared_part(desk):
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/config", json={"shared": SHARED, "personal": PERSONAL}, headers=POST)
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
        await browser.put(
            "/api/secrets/KIBANA_API_KEY", json={"environment": "collaudo", "value": "chiave-evo"}, headers=POST
        )
        r = await browser.get("/api/config/export")

    assert r.status_code == 200
    assert r.headers["content-disposition"].startswith("attachment")
    assert r.json() == {"shared": SHARED}
    assert not any(v in r.text for v in ("u000001", "C:\\\\postman", "un-modello", "psk-di-prova", "chiave-evo"))


async def test_importing_a_colleagues_export_fills_the_shared_part_and_keeps_the_personal_one(desk):
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/config", json={"personal": {"matricola": "u000009"}}, headers=POST)
        r = await browser.post("/api/config/import", json={"shared": SHARED}, headers=POST)
        config = (await browser.get("/api/config")).json()
        rows = (await browser.get("/api/registro")).json()["rows"]

    assert r.status_code == 200
    assert config["shared"] == SHARED
    assert config["personal"]["matricola"] == "u000009"
    assert rows[-1]["text"] == "Configurazione condivisa importata"


async def test_an_import_that_is_not_a_shared_configuration_is_refused(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.post("/api/config/import", json={"personal": PERSONAL}, headers=POST)
        config = (await browser.get("/api/config")).json()

    assert r.status_code == 400
    assert config["personal"]["matricola"] == ""


async def test_a_first_start_stays_on_configurazione_until_everything_mandatory_is_set(desk):
    secrets = [
        ("PSK_1_LIVELLO", None), ("PASSWORD_2_LIVELLO", None), ("KIBANA_API_KEY", "collaudo"),
        ("PASSWORD_TIM", "produzione"),
    ]  # fmt: skip
    async with desk.unlocked_browser() as browser:
        first = (await browser.get("/api/setup")).json()
        await browser.post("/api/config/import", json={"shared": SHARED}, headers=POST)
        for name, environment in secrets[:-1]:
            await browser.put(f"/api/secrets/{name}", json={"environment": environment, "value": "v"}, headers=POST)
        almost = (await browser.get("/api/setup")).json()
        await browser.put("/api/secrets/PASSWORD_TIM", json={"environment": "produzione", "value": "v"}, headers=POST)
        done = (await browser.get("/api/setup")).json()

    assert first == {
        "complete": False,
        "missing": [
            "1° livello · Gateway", "1° livello · Gruppo", "2° livello · Server", "2° livello · Pin del certificato",
            "Segreto PSK_1_LIVELLO", "Segreto PASSWORD_2_LIVELLO", "Segreto KIBANA_API_KEY per collaudo",
            "Segreto PASSWORD_TIM per produzione",
        ],
    }  # fmt: skip
    assert almost == {"complete": False, "missing": ["Segreto PASSWORD_TIM per produzione"]}
    assert done == {"complete": True, "missing": []}
