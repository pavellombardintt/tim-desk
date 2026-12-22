import asyncio

import pytest
from test_agent_lane import POST, _answer, _connect, _secret, desk_config  # noqa: F401
from tim_desk.messages import msg

GREEN = "https://ordini.prod.example.test/cbe/wf/ordini?linea=1"


async def _next(stream, wanted):
    """The data of the next `wanted` event on the page's stream, skipping the others."""
    while True:
        item = await stream.next()
        assert item is not None, f"the stream ended before a {wanted} event"
        if item[0] == wanted:
            return item[1]


async def test_a_held_request_stays_open_in_confirmations_and_passes_as_confirmed_after_yes(desk):
    seen = []
    desk.upstreams.add("ordini.prod.example.test", _answer(seen, 200, "dati-green"))
    await _connect(desk)

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request = asyncio.create_task(desk.agent_lane.get("/" + GREEN, headers={"User-Agent": "tim-access/http.ps1"}))
        pending = await _next(stream, "pending")
        listed = (await browser.get("/api/confirmations")).json()
        assert not request.done()
        assert seen == []

        desk.clock.advance(30)
        answered = await browser.post(f"/api/confirmations/{pending['id']}", json={"answer": "yes"}, headers=POST)
        r = await asyncio.wait_for(request, 5)
        resolved = await _next(stream, "resolved")

    assert pending["sentence"] == msg("confirm_produzione_read", host="ordini.prod.example.test")
    assert pending["technical"] == f"GET {GREEN}"
    assert pending["expires_at"] - pending["asked_at"] == 120
    assert [c["id"] for c in listed["pending"]] == [pending["id"]]
    assert listed["now"] == pending["asked_at"]
    assert answered.status_code == 200
    assert (r.status_code, r.headers["x-desk-verdict"], r.text) == (200, "confirmed", "dati-green")
    assert str(seen[0].url) == GREEN
    assert (resolved["id"], resolved["closed"], resolved["closed_at"]) == (pending["id"], "confirmed",
                                                                           desk.clock.now())  # fmt: skip


async def _held(desk, stream, url=GREEN, method="GET", **kwargs):
    """The agent lane request, still open, and its pending confirmation."""
    request = asyncio.create_task(desk.agent_lane.request(method, "/" + url, **kwargs))
    return request, await _next(stream, "pending")


async def test_no_refuses_the_request_and_nothing_leaves(desk):
    seen = []
    desk.upstreams.add("ordini.prod.example.test", _answer(seen))
    await _connect(desk)

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request, pending = await _held(desk, stream)
        await browser.post(f"/api/confirmations/{pending['id']}", json={"answer": "no"}, headers=POST)
        r = await asyncio.wait_for(request, 5)

    assert (r.status_code, r.headers["x-desk-verdict"]) == (403, "refused")
    assert r.json() == {"verdict": "refused", "reason": "produzione (ordini.prod.example.test): the user answered No"}
    assert seen == []


async def test_two_minutes_without_an_answer_expire_the_request(desk):
    seen = []
    desk.upstreams.add("ordini.prod.example.test", _answer(seen))
    await _connect(desk)

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request, pending = await _held(desk, stream)
        desk.clock.advance(119)
        await asyncio.sleep(0)
        still_open = not request.done()
        desk.clock.advance(1)
        r = await asyncio.wait_for(request, 5)
        resolved = await _next(stream, "resolved")

    assert still_open
    assert (r.status_code, r.headers["x-desk-verdict"]) == (403, "expired")
    assert r.json()["reason"] == "produzione (ordini.prod.example.test): no answer from the user within 2 minutes"
    assert (resolved["closed"], resolved["closed_at"]) == ("expired", pending["expires_at"])
    assert seen == []


async def test_a_confirmation_already_closed_says_so_and_cannot_be_answered_again(desk):
    desk.upstreams.add("ordini.prod.example.test", _answer([]))
    await _connect(desk)

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request, pending = await _held(desk, stream)
        desk.clock.advance(120)
        await asyncio.wait_for(request, 5)
        late = await browser.post(f"/api/confirmations/{pending['id']}", json={"answer": "yes"}, headers=POST)
        opened = await browser.get(f"/api/confirmations/{pending['id']}")
        unknown = await browser.get("/api/confirmations/999")

    assert late.status_code == 409
    assert late.json()["error"] == msg("confirmation_already_closed")
    assert late.json()["confirmation"]["closed"] == "expired"
    assert opened.json()["confirmation"]["closed"] == "expired"
    assert unknown.status_code == 404


async def test_a_decided_confirmation_keeps_the_masked_request_and_what_the_agent_got(desk):
    seen = []
    desk.upstreams.add("ordini.prod.example.test", _answer(seen, 201))
    await _secret(desk, "CLIENT_SECRET_MAILBOT", "produzione", "segreto-green")
    await _connect(desk)
    body = b'{"client_secret":"{{secret:CLIENT_SECRET_MAILBOT}}","eco":"segreto-green","password":"in-chiaro"}'

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request, pending = await _held(desk, stream, method="POST", content=body, headers={
            "User-Agent": "tim-access/http.ps1", "Authorization": "Bearer token-in-chiaro", "x-eco": "segreto-green",
        })  # fmt: skip
        await browser.post(f"/api/confirmations/{pending['id']}", json={"answer": "yes"}, headers=POST)
        await asyncio.wait_for(request, 5)
        settled = await _next(stream, "settled")
        history = (await browser.get("/api/confirmations")).json()

    details = pending["request"]
    headers = {k.lower(): v for k, v in details["headers"]}
    assert (details["method"], details["url"], details["caller"]) == ("POST", GREEN, "tim-access/http.ps1")
    assert (details["rule"], details["guard"]) == ("produzione", msg("guard_detail_produzione", host="ordini.prod.example.test"))
    assert headers["authorization"] == "Bearer ***"
    assert headers["x-eco"] == "{{secret:CLIENT_SECRET_MAILBOT}}"
    assert details["body"] == (
        '{"client_secret":"{{secret:CLIENT_SECRET_MAILBOT}}","eco":"{{secret:CLIENT_SECRET_MAILBOT}}","password":"***"}'
    )
    assert seen[0].content == body.replace(b"{{secret:CLIENT_SECRET_MAILBOT}}", b"segreto-green")
    assert settled["result"] == {"verdict": "confirmed", "status": 201, "reason": None}
    assert history["pending"] == []
    assert [(c["id"], c["closed"], c["result"]["status"]) for c in history["decided"]] == [
        (pending["id"], "confirmed", 201)
    ]
    assert "token-in-chiaro" not in str(history) and "segreto-green" not in str(history)


async def test_a_yes_given_while_the_level_is_down_ends_offline(desk):
    seen = []
    desk.upstreams.add("ordini.prod.example.test", _answer(seen))
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/config", json={"shared": {"level1": {"domains": [".example.test"]}}}, headers=POST)
    await _connect(desk)

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request, pending = await _held(desk, stream)
        await browser.post("/api/connection/close", headers=POST)
        await browser.post(f"/api/confirmations/{pending['id']}", json={"answer": "yes"}, headers=POST)
        r = await asyncio.wait_for(request, 5)
        settled = await _next(stream, "settled")

    assert (r.status_code, r.headers["x-desk-verdict"]) == (403, "offline")
    assert r.json()["reason"] == "1st level down: ask the user to reconnect"
    assert (settled["closed"], settled["result"]["verdict"]) == ("confirmed", "offline")
    assert seen == []


KIBANA_GREEN = "https://kibana-prod.example.test:20443"
KIBANA_EVO = "https://kibana-coll.intranet.example.test"


@pytest.mark.parametrize(
    ("method", "url", "sentence", "guard"),
    [
        ("GET", GREEN, msg("confirm_produzione_read", host="ordini.prod.example.test"),
         msg("guard_detail_produzione", host="ordini.prod.example.test")),
        ("POST", GREEN, msg("confirm_produzione_write", host="ordini.prod.example.test"),
         msg("guard_detail_produzione", host="ordini.prod.example.test")),
        ("POST", f"{KIBANA_GREEN}/internal/search/es", msg("confirm_kibana_produzione_read"),
         msg("guard_detail_kibana_produzione_read", method="POST", path="/internal/search/es")),
        ("POST", f"{KIBANA_GREEN}/s/flybu/internal/bsearch", msg("confirm_kibana_produzione_read"),
         msg("guard_detail_kibana_produzione_read", method="POST", path="/s/flybu/internal/bsearch")),
        ("GET", f"{KIBANA_GREEN}/internal/data_views/_fields_for_wildcard?pattern=fly*",
         msg("confirm_kibana_produzione_read"),
         msg("guard_detail_kibana_produzione_read", method="GET", path="/internal/data_views/_fields_for_wildcard")),
        ("GET", f"{KIBANA_GREEN}/internal/index-pattern-management/resolve_index/fly*",
         msg("confirm_kibana_produzione_read"),
         msg("guard_detail_kibana_produzione_read", method="GET", path="/internal/index-pattern-management/resolve_index/fly*")),
        ("GET", f"{KIBANA_GREEN}/api/status", msg("confirm_kibana_produzione_write"),
         msg("guard_detail_kibana_produzione_write", method="GET", path="/api/status")),
        ("POST", f"{KIBANA_GREEN}/api/console/proxy?path=fly%2F_search&method=POST",
         msg("confirm_kibana_produzione_write"),
         msg("guard_detail_kibana_produzione_write", method="POST", path="/api/console/proxy")),
        ("DELETE", f"{KIBANA_GREEN}/internal/search/ese/abc", msg("confirm_kibana_produzione_write"),
         msg("guard_detail_kibana_produzione_write", method="DELETE", path="/internal/search/ese/abc")),
        ("POST", f"{KIBANA_GREEN}/internal/search/es/..%2f..%2f..%2fapi%2fsaved_objects",
         msg("confirm_kibana_produzione_write"),
         msg("guard_detail_kibana_produzione_write", method="POST", path="/internal/search/es/..%2f..%2f..%2fapi%2fsaved_objects")),
        ("POST", f"{KIBANA_EVO}/api/saved_objects/search", msg("confirm_kibana_collaudo_write"),
         msg("guard_detail_kibana_write", method="POST", path="/api/saved_objects/search")),
        ("POST", f"{KIBANA_EVO}/api/console/proxy?path=fly%2F_doc&method=PUT",
         msg("confirm_es_collaudo_write"),
         msg("guard_detail_es_write", method="PUT", path="fly/_doc")),
        ("POST", f"{KIBANA_EVO}/api/console/proxy?path=fly%2F_doc%3Frouting%3D%2F_search&method=POST",
         msg("confirm_es_collaudo_write"),
         msg("guard_detail_es_write", method="POST", path="fly/_doc?routing=/_search")),
        ("POST", f"{KIBANA_EVO}/api/console/proxy?path=fly%2F_delete_by_query%3Fx%3D%2F_search&method=POST",
         msg("confirm_es_collaudo_write"),
         msg("guard_detail_es_write", method="POST", path="fly/_delete_by_query?x=/_search")),
    ],
)  # fmt: skip
async def test_the_guard_holds_evo_kibana_writes_and_every_produzione_request(desk, method, url, sentence, guard):
    seen = []
    for host in ("ordini.prod.example.test", "kibana-prod.example.test", "kibana-coll.intranet.example.test"):
        desk.upstreams.add(host, _answer(seen))
    await _secret(desk, "KIBANA_API_KEY", "collaudo", "chiave-evo")
    await _secret(desk, "PASSWORD_TIM", "produzione", "password-tim")
    await _connect(desk)

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request, pending = await _held(desk, stream, url=url, method=method)
        held = seen == []
        await browser.post(f"/api/confirmations/{pending['id']}", json={"answer": "yes"}, headers=POST)
        r = await asyncio.wait_for(request, 5)

    assert held
    assert (pending["sentence"], pending["request"]["guard"]) == (sentence, guard)
    assert (r.status_code, r.headers["x-desk-verdict"]) == (200, "confirmed")
    assert len(seen) == 1


async def test_an_agent_that_hangs_up_withdraws_its_confirmation_and_a_late_yes_sends_nothing(desk):
    seen = []
    desk.upstreams.add("ordini.prod.example.test", _answer(seen))
    await _connect(desk)
    hang_up = asyncio.Event()
    received = [{"type": "http.request", "body": b"", "more_body": False}]

    async def receive():
        if received:
            return received.pop(0)
        await hang_up.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        pass

    path = "/https://ordini.prod.example.test/cbe/wf/ordini"
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "GET", "scheme": "http",
        "path": path, "raw_path": path.encode(), "query_string": b"", "root_path": "",
        "headers": [(b"host", b"127.0.0.1:8480")], "client": ("127.0.0.1", 50001), "server": ("127.0.0.1", 8480),
    }  # fmt: skip

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        call = asyncio.create_task(desk.agent_lane_app(scope, receive, send))
        pending = await _next(stream, "pending")
        hang_up.set()
        resolved = await _next(stream, "resolved")
        await asyncio.wait_for(call, 5)
        late = await browser.post(f"/api/confirmations/{pending['id']}", json={"answer": "yes"}, headers=POST)
        rows = (await browser.get("/api/activity")).json()["rows"]

    assert resolved["closed"] == "withdrawn"
    assert late.status_code == 409
    assert seen == []
    assert [r["verdict"] for r in rows if r["kind"] == "agent lane"] == ["withdrawn"]

async def test_the_notifier_hears_a_pending_confirmation_and_its_resolution(desk):
    desk.upstreams.add("ordini.prod.example.test", _answer([]))
    await _connect(desk)

    async with desk.notifier_stream() as notifier, desk.unlocked_browser() as browser:
        request = asyncio.create_task(desk.agent_lane.get("/" + GREEN))
        pending = await notifier.next()
        desk.clock.advance(30)
        await browser.post(f"/api/confirmations/{pending[1]['id']}", json={"answer": "yes"}, headers=POST)
        await asyncio.wait_for(request, 5)
        resolved = await notifier.next()

    assert notifier.status == 200
    assert pending == ("pending", {
        "id": pending[1]["id"], "sentence": msg("confirm_produzione_read", host="ordini.prod.example.test"),
        "technical": f"GET {GREEN}", "expires_in": 120, "closed": None,
    })  # fmt: skip
    assert resolved == ("resolved", {
        "id": pending[1]["id"], "sentence": msg("confirm_produzione_read", host="ordini.prod.example.test"),
        "technical": f"GET {GREEN}", "expires_in": 90, "closed": "confirmed",
    })  # fmt: skip


async def test_the_notifier_hears_at_once_the_confirmations_already_pending(desk):
    desk.upstreams.add("ordini.prod.example.test", _answer([]))
    await _connect(desk)

    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await _next(stream, "rows")
        request, pending = await _held(desk, stream)
        desk.clock.advance(100)
        async with desk.notifier_stream() as notifier:
            announced = await notifier.next()
            desk.clock.advance(20)
            await asyncio.wait_for(request, 5)
            expired = await notifier.next()

    assert announced == ("pending", {
        "id": pending["id"], "sentence": pending["sentence"], "technical": pending["technical"], "expires_in": 20,
        "closed": None,
    })  # fmt: skip
    assert (expired[0], expired[1]["id"], expired[1]["closed"]) == ("resolved", pending["id"], "expired")


async def test_the_notifier_stream_needs_the_page_key_and_ends_at_regenerate(desk):
    old_key = desk.page_key()
    async with desk.notifier_stream(key="not-the-key") as stranger:
        refused = await stranger.next()

    async with desk.notifier_stream() as notifier, desk.unlocked_browser() as browser:
        await browser.post("/api/page-key/regenerate", headers=POST)
        ended = await notifier.next()
    async with desk.notifier_stream(key=old_key) as late:
        late_refused = await late.next()

    assert (stranger.status, refused) == (401, None)
    assert ended is None
    assert (late.status, late_refused) == (401, None)
