import socket

import httpx
import pytest

from tim_desk.levels import LevelFailed

SHARED = {
    "level1": {
        "gateway": "vpn.example.test", "group": "GRUPPO", "user_domain": "DOMINIO",
        "domains": [".intranet.example.test"], "networks": ["10.0.0.0/8"],
    },
    "level2": {"server": "10.1.2.3", "pins": ["pin-sha256:abc="], "domains": [".gke.intranet.example.test"],
               "networks": []},
    "environments": {
        "collaudo": {
            "hosts": ["wf-*-evo.intranet.example.test", "login-evo.intranet.example.test/auth/wonderful/",
                      "api-coll.example.test/cbe/wf/"],
            "kibana": "https://kibana-coll.intranet.example.test",
        },
        "produzione": {"hosts": [".prod.example.test"], "kibana": "kibana-prod.example.test:20443"},
    },
}  # fmt: skip
EVO = "https://wf-ordini-evo.intranet.example.test/cbe/wf/ordini?linea=1"
POST = {"Origin": "http://127.0.0.1:8479"}
PAC = b"""function FindProxyForURL(url, host) {
  if (host == "api-coll.example.test") return "PROXY morto.example.test:8080; PROXY proxy.example.test:8080";
  return "DIRECT";
}"""


@pytest.fixture
def desk_config():
    return {"shared": SHARED, "personal": {"matricola": "u000001"}}


def _answer(seen, status=200, body="ok", **headers):
    def handle(request):
        seen.append(request)
        return httpx.Response(status, text=body, headers=headers)

    return handle


async def _connetti(desk, *, level2=True, pac=None):
    if pac:
        desk.upstreams.add("pac.example.test", lambda r: httpx.Response(200, content=pac))
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
        await browser.put("/api/secrets/PASSWORD_2_LIVELLO", json={"value": "password-di-prova"}, headers=POST)
        await browser.post("/api/connection/connect", headers=POST)
        await browser.post("/api/connection/step", json={"otp": "111111"}, headers=POST)
        if level2:
            await browser.post("/api/connection/step", json={"otp": "222222"}, headers=POST)
            await browser.post("/api/connection/step", json={"code": "4/codice"}, headers=POST)


async def test_a_read_of_an_evo_wonderful_service_reaches_it_as_sent_and_comes_back_allowed(desk):
    seen = []
    desk.upstreams.add("wf-ordini-evo.intranet.example.test", _answer(seen, 201, '{"id":7}', Location="/ordini/7"))
    await _connetti(desk)

    r = await desk.agent_lane.post("/" + EVO, content=b'{"a":1}', headers={"transactionid": "COPILOT-1"})

    assert r.status_code == 201
    assert r.headers["x-desk-verdict"] == "allow"
    assert r.headers["location"] == "/ordini/7"
    assert r.text == '{"id":7}'
    assert str(seen[0].url) == EVO
    assert seen[0].method == "POST"
    assert seen[0].headers["transactionid"] == "COPILOT-1"
    assert seen[0].content == b'{"a":1}'

async def test_loopback_and_the_container_are_denied_on_any_port_even_when_the_configuration_lists_them(desk):
    async with desk.unlocked_browser() as browser:
        hosts = [*SHARED["environments"]["collaudo"]["hosts"], "localhost", "127.0.0.1"]
        await browser.put("/api/config", json={"shared": {"environments": {"collaudo": {"hosts": hosts}}}},
                          headers=POST)  # fmt: skip
    await _connetti(desk)
    container = socket.gethostname().lower()
    urls = [
        "https://127.0.0.1:8479/api/secrets", "https://localhost/", "https://[::1]:8480/status", "https://0x7f.1/",
        "https://2130706433:8481/", "https://[::ffff:127.0.0.1]/", "https://0.0.0.0:8479/",
        "https://host.containers.internal:8479/", f"https://{container}:8479/",
    ]  # fmt: skip

    answers = [await desk.agent_lane.get("/" + url) for url in urls]

    for url, r in zip(urls, answers, strict=True):
        assert (url, r.status_code, r.headers["x-desk-verdict"]) == (url, 403, "deny")
        assert r.json()["verdict"] == "deny"
        assert "il PC o il container stesso" in r.json()["reason"]


@pytest.mark.parametrize(
    ("method", "url", "reason"),
    [
        ("GET", "https://sit.intranet.example.test/cbe/wf/", "sit.intranet.example.test non è un host di collaudo"),
        ("GET", "https://login-evo.intranet.example.test/auth/admin/", "percorso /auth/admin/ non ammesso"),
        ("GET", "https://api-coll.example.test/cbe/wf/../admin", "percorso"),
        ("GET", "https://api-coll.example.test/cbe/wf/%2e%2e/admin", "percorso"),
        ("GET", "http://wf-ordini-evo.intranet.example.test/cbe/wf/", "non è un URL https"),
    ],
)
async def test_unknown_hosts_other_paths_and_plain_http_are_denied_with_the_reason(desk, method, url, reason):
    await _connetti(desk)

    r = await desk.agent_lane.request(method, "/" + url)

    assert r.status_code == 403
    assert r.headers["x-desk-verdict"] == "deny"
    assert r.json()["verdict"] == "deny"
    assert reason in r.json()["reason"]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/saved_objects/_find?type=index-pattern"),
        ("POST", "/api/console/proxy?path=fly-*%2F_search&method=POST"),
        ("POST", "/api/console/proxy?path=fly-*%2F_mapping&method=GET"),
    ],
)
async def test_kibana_and_elasticsearch_reads_of_collaudo_pass(desk, method, path):
    desk.upstreams.add("kibana-coll.intranet.example.test", _answer([]))
    await _connetti(desk)

    r = await desk.agent_lane.request(method, "/https://kibana-coll.intranet.example.test" + path, content=b"{}")

    assert r.status_code == 200
    assert r.headers["x-desk-verdict"] == "allow"


@pytest.mark.parametrize(
    ("method", "url", "reason"),
    [
        ("POST", "https://kibana-coll.intranet.example.test/api/saved_objects/search", "scrittura Kibana"),
        ("POST", "https://kibana-coll.intranet.example.test/api/console/proxy?path=fly%2F_doc&method=PUT",
         "scrittura Elasticsearch: PUT fly/_doc"),
        ("GET", "https://ordini.prod.example.test/cbe/wf/", "produzione (ordini.prod.example.test)"),
        ("GET", "https://kibana-prod.example.test:20443/api/status", "produzione (kibana-prod.example.test)"),
    ],
)  # fmt: skip
async def test_what_needs_a_confirmation_is_denied_until_the_desk_asks_for_confirmations(desk, method, url, reason):
    seen = []
    for host in ("kibana-coll.intranet.example.test", "ordini.prod.example.test", "kibana-prod.example.test"):
        desk.upstreams.add(host, _answer(seen))
    await _connetti(desk)

    r = await desk.agent_lane.request(method, "/" + url)

    assert r.status_code == 403
    assert r.headers["x-desk-verdict"] == "deny"
    assert r.json()["reason"].startswith(reason)
    assert "serve una conferma" in r.json()["reason"]
    assert seen == []


async def test_a_host_of_a_level_that_is_down_is_offline_at_once(desk):
    seen = []
    desk.upstreams.add("wf-ordini-evo.gke.intranet.example.test", _answer(seen))
    async with desk.unlocked_browser() as browser:
        hosts = [*SHARED["environments"]["collaudo"]["hosts"], ".gke.intranet.example.test"]
        await browser.put("/api/config", json={"shared": {"environments": {"collaudo": {"hosts": hosts}}}},
                          headers=POST)  # fmt: skip
    await _connetti(desk, level2=False)

    level2 = await desk.agent_lane.get("/https://wf-ordini-evo.gke.intranet.example.test/")
    async with desk.unlocked_browser() as browser:
        await browser.post("/api/connection/close", headers=POST)
    level1 = await desk.agent_lane.get("/" + EVO)

    assert level2.status_code == 403
    assert level2.headers["x-desk-verdict"] == "offline"
    assert level2.json() == {"verdict": "offline", "reason": "2° livello giù: chiedi all'utente di ricollegarsi"}
    assert level1.json() == {"verdict": "offline", "reason": "1° livello giù: chiedi all'utente di ricollegarsi"}
    assert seen == []


async def test_every_request_is_a_registro_row_without_bodies(desk):
    desk.upstreams.add("wf-ordini-evo.intranet.example.test", _answer([], 200, "risposta-segreta"))
    await _connetti(desk)

    await desk.agent_lane.post("/" + EVO, content=b"corpo-segreto")
    await desk.agent_lane.get("/https://sit.intranet.example.test/")
    await desk.agent_lane.get("/status")
    async with desk.unlocked_browser() as browser:
        rows = [r for r in (await browser.get("/api/registro")).json()["rows"] if r["kind"] == "agent lane"]

    assert [(r["method"], r["url"], r["verdict"], r["status"]) for r in rows] == [
        ("POST", EVO, "allow", 200),
        ("GET", "https://sit.intranet.example.test/", "deny", 403),
        ("GET", "/status", "allow", 200),
    ]
    assert all(r["duration"] == 0 for r in rows)
    assert rows[1]["text"].startswith("GET https://sit.intranet.example.test/ · deny · 403 · ")
    assert "non è un host di collaudo" in rows[1]["text"]
    assert not any(s in str(rows) for s in ("corpo-segreto", "risposta-segreta"))


async def test_status_tells_the_container_the_levels_gcloud_and_the_hosts_of_the_environments(desk):
    await _connetti(desk, level2=False)

    r = await desk.agent_lane.get("/status")

    body = r.json()
    assert r.status_code == 200
    assert r.headers["x-desk-verdict"] == "allow"
    assert body["container"] == {"state": "up"}
    assert (body["level1"]["state"], body["level2"]["state"], body["gcloud"]["state"]) == ("up", "down", "down")
    assert body["level1"]["since"] == desk.clock.now()
    assert body["environments"] == SHARED["environments"]


async def test_a_web_page_cannot_use_the_agent_lane(desk):
    desk.upstreams.add("wf-ordini-evo.intranet.example.test", _answer([]))
    await _connetti(desk)

    r = await desk.agent_lane.post("/" + EVO, headers={"Origin": "https://sito.example.org"})

    assert r.status_code == 403
    assert r.json() == {"verdict": "deny", "reason": "una pagina web non usa la corsia agente"}


async def test_the_request_leaves_through_the_exits_of_the_corporate_pac_in_order(desk):
    desk.upstreams.add("api-coll.example.test", _answer([]))
    desk.upstreams.dead.add("http://morto.example.test:8080")
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/config", json={"shared": {"pac_url": "http://pac.example.test/tpac.pac"}}, headers=POST)
    await _connetti(desk, pac=PAC)

    r = await desk.agent_lane.get("/https://api-coll.example.test/cbe/wf/login")

    assert r.status_code == 200
    assert desk.upstreams.through == [("http://proxy.example.test:8080", "api-coll.example.test")]


async def test_a_host_that_does_not_answer_is_a_502_of_the_desk_marked_as_unreachable(desk):
    await _connetti(desk)

    r = await desk.agent_lane.get("/" + EVO)

    assert r.status_code == 502
    assert r.headers["x-desk-verdict"] == "allow"
    assert r.headers["x-desk-unreachable"] == "1"
    assert r.text.startswith("TIM Desk: wf-ordini-evo.intranet.example.test non raggiungibile (diretta: ")


@pytest.mark.parametrize(
    "url",
    [
        "https://kibana-coll.intranet.example.test/api/console/proxy?path=fly%2F_doc%3Frouting%3D%2F_search&method=POST",
        "https://kibana-coll.intranet.example.test/api/console/proxy?path=fly%2F_delete_by_query%3Fx%3D%2F_search&method=POST",
    ],
)
async def test_an_elasticsearch_write_dressed_as_a_search_in_its_query_is_still_a_write(desk, url):
    desk.upstreams.add("kibana-coll.intranet.example.test", _answer([]))
    await _connetti(desk)

    r = await desk.agent_lane.post("/" + url)

    assert r.status_code == 403
    assert r.json()["reason"].startswith("scrittura Elasticsearch")


async def test_a_path_that_climbs_with_a_semicolon_is_denied(desk):
    await _connetti(desk)

    r = await desk.agent_lane.get("/https://api-coll.example.test/cbe/wf/..;/admin")

    assert r.status_code == 403
    assert "percorso" in r.json()["reason"]


async def test_loopback_comes_before_the_scheme(desk):
    r = await desk.agent_lane.get("/http://127.0.0.1:8479/")

    assert r.status_code == 403
    assert "il PC o il container stesso" in r.json()["reason"]


async def test_a_request_for_another_host_name_than_loopback_is_refused(desk):
    desk.upstreams.add("wf-ordini-evo.intranet.example.test", _answer([]))
    await _connetti(desk)

    r = await desk.agent_lane.get("/" + EVO, headers={"Host": "rebinding.example.org:8480"})

    assert r.status_code == 403
    assert r.json()["verdict"] == "deny"
    assert "rebinding.example.org" in r.json()["reason"]


async def test_status_says_when_the_gcloud_login_has_expired(desk):
    await _connetti(desk)
    desk.levels.tokens.append(LevelFailed("Reauthentication failed"))

    r = await desk.agent_lane.get("/status")

    assert r.json()["gcloud"]["state"] == "expired"
    assert "Reauthentication failed" in r.json()["gcloud"]["error"]


async def test_the_page_shows_gcloud_as_expired_after_the_status_check(desk):
    await _connetti(desk)
    desk.levels.tokens.append(LevelFailed("Reauthentication failed"))

    async with desk.unlocked_browser() as browser:
        async with desk.event_stream(browser) as stream:
            assert (await stream.next())[0] == "rows"

            await desk.agent_lane.get("/status")
            event, connection = await stream.next()
            assert (await stream.next())[0] == "registro"

    assert event == "collegamento"
    assert connection["levels"]["gcloud"]["state"] == "expired"
    assert "Reauthentication failed" in connection["levels"]["gcloud"]["error"]
