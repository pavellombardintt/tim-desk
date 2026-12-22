"""The Transaction section: the transaction path from Kibana, through the user lane, with Discover-shaped fake Kibanas
for evo (7.17) and green (8.19)."""

import base64

import pytest

from tim_desk.messages import msg

POST = {"Origin": "http://127.0.0.1:8479"}
KIBANA_EVO = "kibana-evo.example.test"
KIBANA_GREEN = "kibana-green.example.test"
API_KEY = "chiave-di-kibana-evo"
PASSWORD = "password-tim-di-prova"
MATRICOLA = "U0000001"
TX = "A15028900548E30FA87722AF"
PROXY = "WF-cbe-wf-consistency-v2-mobile-lines"
GATEWAY_EVO = "fly.channel.application.business.json-2027.01.15"
SERVICES_EVO = "fly.channel.business.application-2027.01.15"
GATEWAY_GREEN = ".ds-fly.channel.business.application.json-2027.01.15-000001"
SERVICES_GREEN = ".ds-fly.channel.business.application-2027.01.15-000001"


@pytest.fixture
def desk_config():
    return {
        "shared": {
            "environments": {
                "collaudo": {"hosts": ["svc-evo.example.test"], "kibana": f"http://{KIBANA_EVO}"},
                "produzione": {"hosts": [".prod.example.test"], "kibana": f"http://{KIBANA_GREEN}:20443"},
            },
        },
        "personal": {"matricola": MATRICOLA},
    }


@pytest.fixture
async def evo(desk):
    kibana = desk.kibana(KIBANA_EVO, 80, 7, f"ApiKey {API_KEY}")
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/secrets/KIBANA_API_KEY", json={"environment": "collaudo", "value": API_KEY},
                          headers=POST)  # fmt: skip
    return kibana


def gateway(at, log_type, tx=TX, proxy=PROXY, **evento):
    return {"@timestamp": at, "Evento": {"log_type": log_type, "transaction_id": tx, "apiProxyName": proxy, **evento}}


def service(at, container, log_type, tx=TX, **evento):
    return {"@timestamp": at, "kubernetes": {"container": {"name": container}},
            "Evento": {"log_type": log_type, "transaction_id": tx, **evento}}  # fmt: skip


def a_path_with_retries(kibana, gateway_index=GATEWAY_EVO, services_index=SERVICES_EVO):
    """As wf-consistency left one on evo: a provider call that fails twice, the BFF answers 200 all the same."""
    ext = {"external_service": "EASYAPIHTTPCLIENT", "external_operation": "mobile2NetworkTwin"}
    login = {"external_service": "CSBHTTPCLIENT", "external_operation": "loginByLine"}
    for index, doc in [
        (gateway_index, gateway("2027-01-15T07:23:49.315Z", "agw_request", http_method="GET",
                                url="https://api.example.test/cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim")),
        (services_index, service("2027-01-15T07:23:49.339Z", "wf-consistency", "us_request", http_method="GET",
                                 service_operation="getSimInfo", url="/cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim")),
        (services_index, service("2027-01-15T07:23:49.340Z", "wf-consistency", "ext_request", external_attempt="1", **login)),
        (services_index, service("2027-01-15T07:23:49.499Z", "wf-consistency", "ext_response", external_attempt="1",
                                 http_status_code="200", elapsed_time="159", **login)),
        (services_index, service("2027-01-15T07:23:49.986Z", "wf-consistency", "ext_request", external_attempt="1", **ext)),
        (services_index, service("2027-01-15T07:23:50.047Z", "wf-consistency", "ext_response", external_attempt="1",
                                 http_status_code="502", elapsed_time="61", error_code="ERROR", log_level="ERROR", **ext)),
        (services_index, service("2027-01-15T07:23:52.048Z", "wf-consistency", "ext_request", external_attempt="2", **ext)),
        (services_index, service("2027-01-15T07:23:52.209Z", "wf-consistency", "ext_response", external_attempt="2",
                                 http_status_code="502", elapsed_time="161", error_code="ERROR", log_level="ERROR", **ext)),
        (services_index, service("2027-01-15T07:23:52.210Z", "wf-consistency", "us_internal", log_level="WARN",
                                 message="Unable to fetch M2NT for line, returning null")),
        (services_index, service("2027-01-15T07:23:52.211Z", "wf-consistency", "us_response", http_method="GET",
                                 http_status_code="200", elapsed_time="2875")),
        (gateway_index, gateway("2027-01-15T07:23:52.217Z", "agw_response", http_method="GET", http_status_code="200",
                                error_code="GWBUS_OK", elapsed_time="2901")),
        # Not this transaction, and not an index of the Transaction section.
        (services_index, service("2027-01-15T07:23:50.000Z", "wf-consistency", "us_request", tx="ALTRA")),
        ("altro-indice", service("2027-01-15T07:23:50.000Z", "wf-consistency", "us_internal", message="altrove")),
    ]:  # fmt: skip
        kibana.add(index, doc)


def rows(path):
    return [
        (x["kind"], x["name"], [(r["who"], r["what"], r.get("attempt"), r.get("status"), r.get("error_code"),
                                 r.get("elapsed")) for r in x["rows"]])
        for x in path["exchanges"]
    ]  # fmt: skip


async def test_the_path_of_an_evo_transaction_comes_grouped_by_inbound_exchange_in_order(desk, evo):
    a_path_with_retries(evo)
    async with desk.unlocked_browser() as browser:
        r = await browser.get("/api/transaction/path", params={"environment": "collaudo", "id": TX, "window": "24h"})

    assert r.status_code == 200, r.text
    assert rows(r.json()) == [
        ("gateway", PROXY, [("bot → gateway", "GET /cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim", None, 200,
                             "GWBUS_OK", 2901)]),
        ("bff", "wf-consistency", [
            ("gateway → wf-consistency", "getSimInfo", None, 200, None, 2875),
            ("wf-consistency → CSBHTTPCLIENT", "loginByLine", 1, 200, None, 159),
            ("wf-consistency → EASYAPIHTTPCLIENT", "mobile2NetworkTwin", 1, 502, "ERROR", 61),
            ("wf-consistency → EASYAPIHTTPCLIENT", "mobile2NetworkTwin", 2, 502, "ERROR", 161),
            ("wf-consistency", "Unable to fetch M2NT for line, returning null", None, None, None, None),
        ]),
    ]  # fmt: skip
    # One query shape: Discover's search, match_phrase on the transaction id, on the two indices of evo.
    search = evo.searches[0]
    assert search["index"] == "fly.channel.application.business.json-*,fly.channel.business.application-*"
    assert {"match_phrase": {"Evento.transaction_id": TX}} in search["body"]["query"]["bool"]["filter"]


async def test_the_first_bad_record_is_the_first_failed_attempt_even_when_the_bff_answers_200(desk, evo):
    a_path_with_retries(evo)
    async with desk.unlocked_browser() as browser:
        path = (await browser.get("/api/transaction/path",
                                  params={"environment": "collaudo", "id": TX, "window": "24h"})).json()  # fmt: skip

    flat = [r for x in path["exchanges"] for r in x["rows"]]
    assert [(r["what"], r["attempt"]) for r in flat if r["bad"]] == [("mobile2NetworkTwin", 1), ("mobile2NetworkTwin", 2)]
    first = next(r for r in flat if path["first_bad"] in r["records"])
    assert (first["what"], first["attempt"], first["status"]) == ("mobile2NetworkTwin", 1, 502)
    assert path["messages"] == []


@pytest.fixture
async def green(desk):
    basic = base64.b64encode(f"{MATRICOLA}:{PASSWORD}".encode()).decode()
    kibana = desk.kibana(KIBANA_GREEN, 20443, 8, f"Basic {basic}")
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/secrets/PASSWORD_TIM", json={"environment": "produzione", "value": PASSWORD},
                          headers=POST)  # fmt: skip
    return kibana


@pytest.fixture(params=["collaudo", "produzione"])
def where(request, evo, green):
    """A test that takes it runs on evo and on green: the environment, its Kibana and its gateway's index."""
    return (request.param, evo, GATEWAY_EVO) if request.param == "collaudo" else (request.param, green, GATEWAY_GREEN)


@pytest.mark.parametrize(
    ("answer", "messages", "missing"),
    [
        # The gateway passed it to wf-traffic, which left no rows (a plain-text image): the page does not guess.
        ({"http_status_code": "504", "error_code": "GWBUS_TIMEOUT"}, [msg("tx_bff_missing", bff="wf-traffic")],
         ["wf-traffic"]),
        # The gateway refused it: no BFF was ever reached.
        ({"http_status_code": "403", "error_code": "GW013"}, [msg("tx_gateway_refused", code="GW013")], []),
        # Still on its way: nothing to say yet.
        (None, [], []),
    ],
)  # fmt: skip
async def test_a_bff_the_gateway_reached_without_rows_is_said_and_never_guessed(desk, where, answer, messages, missing):
    environment, kibana, gateway_index = where
    proxy = "WF-cbe-wf-traffic-credit"
    kibana.add(gateway_index, gateway("2027-01-15T07:30:00.000Z", "agw_request", proxy=proxy, http_method="GET",
                                      url="https://api.example.test/cbe/wf/traffic/3312404843/credit"))  # fmt: skip
    if answer:
        kibana.add(gateway_index, gateway("2027-01-15T07:30:01.000Z", "agw_response", proxy=proxy, **answer))
    async with desk.unlocked_browser() as browser:
        path = (await browser.get("/api/transaction/path",
                                  params={"environment": environment, "id": TX, "window": "24h"})).json()  # fmt: skip

    assert (path["messages"], path["missing"]) == (messages, missing)
    assert [x["kind"] for x in path["exchanges"]] == ["gateway"]


async def test_a_green_path_with_a_second_bff_and_a_provider_s_lines_comes_from_green_s_own_indices(desk, green):
    login = {"external_service": "WFLOGINHTTPCLIENT", "external_operation": "checkLine", "external_attempt": "1"}
    for index, doc in [
        (GATEWAY_GREEN, gateway("2027-01-15T07:40:00.000Z", "agw_request", http_method="GET",
                                url="https://api.example.test/cbe/wf/consistency/v2/mobile/lines")),
        (SERVICES_GREEN, service("2027-01-15T07:40:00.010Z", "wf-consistency", "us_request", service_operation="getLines")),
        (SERVICES_GREEN, service("2027-01-15T07:40:00.020Z", "wf-consistency", "ext_request", **login)),
        (SERVICES_GREEN, service("2027-01-15T07:40:00.030Z", "wf-login", "us_request", service_operation="checkLine")),
        (SERVICES_GREEN, service("2027-01-15T07:40:00.040Z", "bu-kc-login", "", log_level="ERROR",
                                 message="user not found")),
        (SERVICES_GREEN, service("2027-01-15T07:40:00.050Z", "wf-login", "us_response", http_status_code="404",
                                 error_code="LINE_NOT_FOUND", elapsed_time="20")),
        (SERVICES_GREEN, service("2027-01-15T07:40:00.060Z", "wf-consistency", "ext_response", http_status_code="404",
                                 error_code="LINE_NOT_FOUND", elapsed_time="40", **login)),
        (SERVICES_GREEN, service("2027-01-15T07:40:00.070Z", "wf-consistency", "us_response", http_status_code="404",
                                 error_code="LINE_NOT_FOUND", elapsed_time="60")),
        (GATEWAY_GREEN, gateway("2027-01-15T07:40:00.080Z", "agw_response", http_status_code="404",
                                error_code="GWBUS_LINE_NOT_FOUND", elapsed_time="80")),
    ]:  # fmt: skip
        green.add(index, doc)
    async with desk.unlocked_browser() as browser:
        r = await browser.get("/api/transaction/path", params={"environment": "produzione", "id": TX, "window": "24h"})

    assert r.status_code == 200, r.text
    assert rows(r.json()) == [
        ("gateway", PROXY, [("bot → gateway", "GET /cbe/wf/consistency/v2/mobile/lines", None, 404,
                             "GWBUS_LINE_NOT_FOUND", 80)]),
        ("bff", "wf-consistency", [
            ("gateway → wf-consistency", "getLines", None, 404, "LINE_NOT_FOUND", 60),
            ("wf-consistency → WFLOGINHTTPCLIENT", "checkLine", 1, 404, "LINE_NOT_FOUND", 40),
        ]),
        ("bff", "wf-login", [("wf-consistency → wf-login", "checkLine", None, 404, "LINE_NOT_FOUND", 20)]),
        ("provider", "bu-kc-login", [("bu-kc-login", "user not found", None, None, None, None)]),
    ]  # fmt: skip
    path = r.json()
    first = next(r for x in path["exchanges"] for r in x["rows"] if path["first_bad"] in r["records"])
    assert first["who"] == "bu-kc-login"  # the ERROR line, before any answer went back
    assert green.searches[0]["index"] == "fly.channel.business.application.json,fly.channel.business.application"
    assert path["total"] == 9


async def test_what_stops_a_search_is_said_on_the_page(desk):
    wrong = desk.kibana(KIBANA_EVO, 80, 7, "ApiKey quella-giusta")
    params = {"environment": "collaudo", "id": TX, "window": "24h"}
    async with desk.unlocked_browser() as browser:
        no_secret = await browser.get("/api/transaction/path", params=params)
        await browser.put("/api/secrets/KIBANA_API_KEY", json={"environment": "collaudo", "value": API_KEY},
                          headers=POST)  # fmt: skip
        rejected = await browser.get("/api/transaction/path", params=params)
        secret = next(s for s in (await browser.get("/api/secrets")).json()["secrets"] if s["name"] == "KIBANA_API_KEY")
        config = (await browser.get("/api/config")).json()
        config["shared"]["level2"]["domains"] = [KIBANA_EVO]
        await browser.put("/api/config", json={"shared": config["shared"]}, headers=POST)
        level_down = await browser.get("/api/transaction/path", params=params)

    assert no_secret.status_code == 400
    assert no_secret.json()["error"] == msg(
        "tx_kibana_missing_secret",
        environment="collaudo",
        detail=msg("secret_no_value_env", name="KIBANA_API_KEY", environment="collaudo"),
    )
    assert rejected.status_code == 502
    assert rejected.json()["error"] == msg("tx_kibana_rejected", environment="collaudo", secret="KIBANA_API_KEY")
    assert secret["values"][0]["last_rejected"] is not None
    assert level_down.status_code == 503
    assert level_down.json()["error"] == msg("tx_level_down", level=msg("level.level2"), environment="collaudo")
    assert len(wrong.searches) == 0


async def test_trova_lists_the_gateway_s_calls_by_proxy_and_url_around_a_time_and_the_chosen_one_is_under_review(
    desk, where
):
    environment, kibana, gateway_index = where
    url = "https://api.example.test/cbe/wf/consistency/v2/mobile/lines/888/{line}/sim"
    for tx, at, proxy, line, status in [
        ("TX-PRIMA", "2027-01-15T07:21:00.000Z", PROXY, "3312404843", "200"),
        ("TX-DOPO", "2027-01-15T07:24:00.000Z", PROXY, "3312404843", "500"),
        ("TX-ALTRA-LINEA", "2027-01-15T07:22:00.000Z", PROXY, "3399999999", "200"),
        ("TX-ALTRO-PROXY", "2027-01-15T07:22:30.000Z", "WF-cbe-wf-traffic-credit", "3312404843", "200"),
        ("TX-TROPPO-PRESTO", "2027-01-15T07:00:00.000Z", PROXY, "3312404843", "200"),
    ]:  # fmt: skip
        kibana.add(gateway_index, gateway(at, "agw_request", tx=tx, proxy=proxy, http_method="GET",
                                          url=url.format(line=line)))  # fmt: skip
        kibana.add(gateway_index, gateway(at.replace(":00.000Z", ":01.500Z"), "agw_response", tx=tx, proxy=proxy,
                                          http_method="GET", url=url.format(line=line), http_status_code=status,
                                          error_code="GWBUS_OK" if status == "200" else "GWBUS_KO"))  # fmt: skip
    around = 1_800_000_000 - 37 * 60  # 07:23 UTC
    async with desk.unlocked_browser() as browser:
        found = await browser.get("/api/transaction/find", params={
            "environment": environment, "proxy": "consistency-v2-mobile", "url": "3312404843", "at": around,
            "minutes": 5,
        })  # fmt: skip
        nothing_asked = await browser.get("/api/transaction/find", params={"environment": environment, "at": around})
        chosen = found.json()["candidates"][0]
        put = await browser.put("/api/transaction", json={"id": chosen["id"], "environment": environment,
                                                          "at": chosen["at"]}, headers=POST)  # fmt: skip
        under_review = (await browser.get("/api/transaction")).json()["transaction"]

    assert found.status_code == 200, found.text
    assert [(c["id"], c["proxy"], c["status"], c["error_code"]) for c in found.json()["candidates"]] == [
        ("TX-DOPO", PROXY, 500, "GWBUS_KO"),
        ("TX-PRIMA", PROXY, 200, "GWBUS_OK"),
    ]
    assert found.json()["candidates"][0]["at"] == 1_800_000_000 - 36 * 60
    # Only the gateway's index of that environment.
    assert kibana.searches[0]["index"] == {"collaudo": "fly.channel.application.business.json-*",
                                           "produzione": "fly.channel.business.application.json"}[environment]
    assert nothing_asked.status_code == 400
    assert put.status_code == 200
    assert under_review == {"id": "TX-DOPO", "environment": environment, "at": 1_800_000_000 - 36 * 60, "call": None}

async def test_a_record_opens_its_fields_and_only_on_request_its_bodies_with_the_sensitive_headers_masked(desk, evo):
    evo.add(GATEWAY_EVO, {**gateway("2027-01-15T07:50:00.000Z", "agw_request", http_method="POST", url="/cbe/x"),
                          "headers_obj": {"authorization": "Bearer gateway-token", "useragent": "bot/1"},
                          "message": '{"body_req":"in chiaro"}'})  # fmt: skip
    evo.add(SERVICES_EVO, service(
        "2027-01-15T07:50:00.100Z", "wf-request", "us_request", service_operation="createMailContactRequest",
        session_jwt="eyJ.jwt.di-prova", body_req='{"email":"cliente@example.test"}',
        headers_req='{"Authorization":"Bearer bff-token","sessionjwt":"eyJ.altro","transactionid":"%s"}' % TX,
    ))  # fmt: skip
    async with desk.unlocked_browser() as browser:
        path = (await browser.get("/api/transaction/path",
                                  params={"environment": "collaudo", "id": TX, "window": "24h"})).json()  # fmt: skip
        gw_key, bff_key = (x["rows"][0]["records"][0] for x in path["exchanges"])
        fields = {}
        for key in (gw_key, bff_key):
            r = await browser.get("/api/transaction/record", params={"environment": "collaudo", "key": key})
            assert r.status_code == 200, r.text
            fields[key] = r.json()["fields"]
        bodies = (await browser.get("/api/transaction/record/bodies",
                                    params={"environment": "collaudo", "key": bff_key})).json()  # fmt: skip
        gw_bodies = (await browser.get("/api/transaction/record/bodies",
                                       params={"environment": "collaudo", "key": gw_key})).json()  # fmt: skip
        elsewhere = await browser.get("/api/transaction/record", params={"environment": "collaudo",
                                                                         "key": "altro-indice/doc1"})  # fmt: skip

    assert fields[bff_key]["Evento.service_operation"] == "createMailContactRequest"
    assert fields[bff_key]["kubernetes.container.name"] == "wf-request"
    assert fields[bff_key]["Evento.session_jwt"] == "***"
    assert not {"Evento.body_req", "Evento.headers_req"} & set(fields[bff_key])
    assert not {"message", "headers_obj.authorization", "headers_obj.useragent"} & set(fields[gw_key])
    assert bodies["body_req"] == '{"email":"cliente@example.test"}'
    assert bodies["headers_req"] == {"Authorization": "Bearer ***", "sessionjwt": "***", "transactionid": TX}
    assert gw_bodies["headers_req"] == {"authorization": "Bearer ***", "useragent": "bot/1"}
    assert elsewhere.status_code == 400


@pytest.mark.parametrize(
    ("params", "searched", "wider"),
    [
        # A call's transaction: its time ± 5 minutes; nothing there, the next window is the last 24 h.
        ({"window": "around", "at": 1_799_990_000}, (1_799_989_700, 1_799_990_300), "24h"),
        ({"window": "24h"}, (1_800_000_000 - 24 * 3600, 1_800_000_000), "7d"),
        ({"window": "7d"}, (1_800_000_000 - 7 * 24 * 3600, 1_800_000_000), "30d"),
        ({"window": "30d"}, (1_800_000_000 - 30 * 24 * 3600, 1_800_000_000), None),
    ],
)  # fmt: skip
async def test_the_window_is_around_a_known_time_or_back_from_now_and_an_empty_one_offers_a_wider(
    desk, evo, params, searched, wider
):
    async with desk.unlocked_browser() as browser:
        path = (await browser.get("/api/transaction/path",
                                  params={"environment": "collaudo", "id": TX, **params})).json()  # fmt: skip

    bounds = next(f["range"]["@timestamp"] for f in evo.searches[0]["body"]["query"]["bool"]["filter"] if "range" in f)
    assert (bounds["gte"], bounds["lte"]) == (searched[0] * 1000, searched[1] * 1000)
    assert (path["exchanges"], path["wider"]) == ([], wider)


async def test_a_window_the_desk_does_not_know_is_refused(desk, evo):
    async with desk.unlocked_browser() as browser:
        unknown = await browser.get("/api/transaction/path", params={"environment": "collaudo", "id": TX, "window": "1y"})
        no_time = await browser.get("/api/transaction/path", params={"environment": "collaudo", "id": TX,
                                                                     "window": "around"})  # fmt: skip
        no_env = await browser.get("/api/transaction/path", params={"environment": "evo", "id": TX})

    assert [r.status_code for r in (unknown, no_time, no_env)] == [400, 400, 400]
    assert evo.searches == []
