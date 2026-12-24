from tim_desk.configuration import FIELDS_BY_PATH
from tim_desk.messages import msg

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
    "clients": {"gitlab": "gitlab.example.test", "kube_clusters": ["collaudo=progetto-coll/europe-west4/cluster-coll"]},
}
PERSONAL = {
    "matricola": "u000001",
    "postman_folders": ["C:\\postman"],
    "chat_folders": ["C:\\code"],
    "chat_model": "un-modello",
    "browser": "chrome.exe",
    "language": "en",
    "theme": "dark",
}


async def test_a_first_start_has_an_empty_configuration(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.get("/api/config")

    assert r.json()["shared"] == {
        "level1": {"gateway": "", "group": "", "user_domain": "", "domains": [], "networks": []},
        "level2": {"server": "", "pins": [], "domains": [], "networks": []},
        "pac_url": "",
        "environments": {"collaudo": {"hosts": [], "kibana": ""}, "produzione": {"hosts": [], "kibana": ""}},
        "clients": {"gitlab": "", "kube_clusters": []},
    }
    assert r.json()["personal"] == {
        "matricola": "", "postman_folders": [], "chat_folders": [], "chat_model": "", "browser": "", "language": "",
        "theme": "",
    }  # fmt: skip


async def test_saving_the_shared_and_personal_configuration_with_an_event_without_values(desk):
    async with desk.unlocked_browser() as browser:
        saved = await browser.put("/api/config", json={"shared": SHARED, "personal": PERSONAL}, headers=POST)
        desk.clock.advance(5)
        changed = await browser.put("/api/config", json={"personal": {"matricola": "u000002"}}, headers=POST)
        r = await browser.get("/api/config")
        rows = (await browser.get("/api/activity")).json()["rows"]

    assert saved.status_code == 200
    assert changed.status_code == 200
    assert r.json()["shared"] == SHARED
    assert r.json()["personal"] == {**PERSONAL, "matricola": "u000002"}
    assert rows[-1]["message"] == msg("config_changed", fields=[FIELDS_BY_PATH["personal.matricola"].message])
    assert rows[-2]["message"]["code"] == "config_changed"
    assert rows[-2]["message"]["params"]["fields"][:2] == [
        FIELDS_BY_PATH["shared.level1.gateway"].message,
        FIELDS_BY_PATH["shared.level1.group"].message,
    ]
    assert not any(v in str(rows) for v in ("vpn.example.test", "u000001", "u000002", "10.1.2.3"))


async def test_a_network_that_is_not_an_address_range_is_refused_and_nothing_is_saved(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.put(
            "/api/config", json={"shared": {"level1": {"gateway": "x", "networks": ["10.0.0.0/33"]}}}, headers=POST
        )
        after = await browser.get("/api/config")

    assert r.status_code == 400
    assert r.json()["error"] == msg(
        "config_invalid_network", field=FIELDS_BY_PATH["shared.level1.networks"].message, value="10.0.0.0/33"
    )
    assert after.json()["shared"]["level1"]["gateway"] == ""


async def test_domains_pasted_as_addresses_are_saved_as_names_and_what_is_not_a_name_is_refused(desk):
    domains = ["https://GitLab.example.test/", "http://kibana.example.test:5601/app/discover", ".example.test",
               "jenkins.example.test  sonar.example.test,nexus.example.test"]  # fmt: skip
    async with desk.unlocked_browser() as browser:
        saved = await browser.put("/api/config", json={"shared": {"level1": {"domains": domains}}}, headers=POST)
        config = (await browser.get("/api/config")).json()
        wrong = await browser.put(
            "/api/config", json={"shared": {"level2": {"domains": ["gitlab_example"]}}}, headers=POST
        )

    assert saved.status_code == 200
    assert config["shared"]["level1"]["domains"] == [
        "gitlab.example.test", "kibana.example.test", ".example.test", "jenkins.example.test", "sonar.example.test",
        "nexus.example.test",
    ]  # fmt: skip
    assert wrong.status_code == 400
    assert wrong.json()["error"] == msg(
        "config_invalid_domain", field=FIELDS_BY_PATH["shared.level2.domains"].message, value="gitlab_example"
    )


async def test_hosts_of_an_environment_keep_their_path_prefix_and_what_is_not_a_host_is_refused(desk):
    hosts = ["https://API.example.test/cbe/WF/", "wf-*-evo.example.test", ".prod.example.test"]
    async with desk.unlocked_browser() as browser:
        saved = await browser.put(
            "/api/config", json={"shared": {"environments": {"collaudo": {"hosts": hosts}}}}, headers=POST
        )
        config = (await browser.get("/api/config")).json()
        wrong = await browser.put(
            "/api/config", json={"shared": {"environments": {"produzione": {"hosts": ["api example"]}}}}, headers=POST
        )

    assert saved.status_code == 200
    assert config["shared"]["environments"]["collaudo"]["hosts"] == [
        "api.example.test/cbe/WF/", "wf-*-evo.example.test", ".prod.example.test",
    ]  # fmt: skip
    assert wrong.status_code == 400
    assert wrong.json()["error"] == msg(
        "config_invalid_host", field=FIELDS_BY_PATH["shared.environments.produzione.hosts"].message, value="api example"
    )


async def test_a_kubernetes_cluster_that_is_not_name_project_location_cluster_is_refused(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.put(
            "/api/config", json={"shared": {"clients": {"kube_clusters": ["collaudo=cluster-coll"]}}}, headers=POST
        )

    assert r.status_code == 400
    assert r.json()["error"] == msg(
        "config_invalid_cluster", field=FIELDS_BY_PATH["shared.clients.kube_clusters"].message,
        value="collaudo=cluster-coll",
    )  # fmt: skip


async def test_export_for_a_colleague_gives_only_the_shared_part(desk):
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
        await browser.put("/api/config", json={"personal": {"matricola": "u000009", "language": "it"}}, headers=POST)
        r = await browser.post("/api/config/import", json={"shared": SHARED}, headers=POST)
        config = (await browser.get("/api/config")).json()
        rows = (await browser.get("/api/activity")).json()["rows"]

    assert r.status_code == 200
    assert config["shared"] == SHARED
    assert config["personal"]["matricola"] == "u000009"
    assert config["personal"]["language"] == "it"
    assert rows[-1]["message"] == msg("config_shared_imported")


async def test_an_import_that_is_not_a_shared_configuration_is_refused(desk):
    async with desk.unlocked_browser() as browser:
        r = await browser.post("/api/config/import", json={"personal": PERSONAL}, headers=POST)
        config = (await browser.get("/api/config")).json()

    assert r.status_code == 400
    assert r.json()["error"] == msg("config_not_shared_export")
    assert config["personal"]["matricola"] == ""


async def test_personal_theme_defaults_empty_accepts_light_and_dark_and_rejects_others(desk):
    async with desk.unlocked_browser() as browser:
        initial = (await browser.get("/api/config")).json()
        to_dark = await browser.put("/api/config", json={"personal": {"theme": "DARK"}}, headers=POST)
        after_dark = (await browser.get("/api/config")).json()
        to_light = await browser.put("/api/config", json={"personal": {"theme": "light"}}, headers=POST)
        after_light = (await browser.get("/api/config")).json()
        to_system = await browser.put("/api/config", json={"personal": {"theme": ""}}, headers=POST)
        after_system = (await browser.get("/api/config")).json()
        bad = await browser.put("/api/config", json={"personal": {"theme": "sepia"}}, headers=POST)

    assert initial["personal"]["theme"] == ""
    assert to_dark.status_code == 200 and after_dark["personal"]["theme"] == "dark"
    assert to_light.status_code == 200 and after_light["personal"]["theme"] == "light"
    assert to_system.status_code == 200 and after_system["personal"]["theme"] == ""
    assert bad.status_code == 400
    assert bad.json()["error"] == msg(
        "config_invalid_theme", field=FIELDS_BY_PATH["personal.theme"].message, value="sepia"
    )

