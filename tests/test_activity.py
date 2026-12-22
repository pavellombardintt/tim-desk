from tim_desk.messages import msg

LOCKED = msg("page_locked")
ORIGIN = "http://127.0.0.1:8479"


async def test_regenerate_is_a_desk_event_in_the_activity_in_time_order(desk):
    async with desk.unlocked_browser() as browser:
        desk.clock.advance(30)
        await browser.post("/api/page-key/regenerate", headers={"Origin": ORIGIN})
        r = await browser.get("/api/activity")

    rows = r.json()["rows"]
    assert r.status_code == 200
    assert rows[0]["kind"] == "desk"
    assert rows[0]["message"] == msg("desk_started")
    assert rows[-1]["kind"] == "desk"
    assert rows[-1]["message"] == msg("page_key_regenerated")
    assert rows[-1]["at"] == desk.clock.now()
    assert [row["at"] for row in rows] == sorted(row["at"] for row in rows)


async def test_the_activity_answers_only_with_the_cookie(desk):
    async with desk.new_browser() as browser:
        r = await browser.get("/api/activity")

    assert r.status_code == 401
    assert r.json() == {"error": LOCKED}


async def test_an_open_page_receives_new_activity_rows_as_they_happen(desk):
    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        snapshot, rows = await stream.next()
        desk.clock.advance(5)
        async with desk.unlocked_browser():
            pass
        event, row = await stream.next()

    assert stream.status == 200
    assert snapshot == "rows"
    assert rows[0]["message"] == msg("desk_started")
    assert event == "activity"
    assert row["kind"] == "desk"
    assert row["message"] == msg("page_opened_one_time_link")
    assert row["at"] == desk.clock.now()


async def test_regenerate_closes_the_stream_of_the_other_browsers_before_its_row(desk):
    async with desk.unlocked_browser() as other, desk.unlocked_browser() as presser:
        async with desk.event_stream(other) as stream:
            await stream.next()
            await presser.post("/api/page-key/regenerate", headers={"Origin": ORIGIN})
            end = await stream.next()

    assert stream.status == 200
    assert end is None
