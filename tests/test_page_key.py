from tim_desk.messages import msg

LOCKED = msg("page_locked")
ORIGIN = "http://127.0.0.1:8479"
REGENERATE = "/api/page-key/regenerate"


async def test_without_the_cookie_the_page_says_only_to_open_it_from_the_start_menu(desk):
    async with desk.new_browser() as browser:
        r = await browser.get("/", headers={"Accept-Language": "it-IT"})

    assert r.status_code == 401
    assert 'data-code="page_locked"' in r.text
    assert "Apri TIM Desk" in r.text


async def test_the_one_time_link_unlocks_the_page_with_an_httponly_strict_cookie(desk):
    url = await desk.one_time_link()

    async with desk.new_browser() as browser:
        r = await desk.open_link(browser, url)
        page = await browser.get("/")

    assert r.status_code == 200
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=strict" in cookie
    assert page.status_code == 200
    assert "TIM Desk" in page.text


async def test_the_one_time_link_works_only_once(desk):
    url = await desk.one_time_link()
    async with desk.new_browser() as first:
        await desk.open_link(first, url)

    async with desk.new_browser() as second:
        r = await desk.open_link(second, url)
        page = await second.get("/")

    assert r.status_code == 401
    assert "set-cookie" not in r.headers
    assert 'data-code="page_locked"' in page.text


async def test_the_one_time_link_expires_after_60_seconds(desk):
    url = await desk.one_time_link()
    desk.clock.advance(61)

    async with desk.new_browser() as browser:
        r = await desk.open_link(browser, url)

    assert r.status_code == 401
    assert 'data-code="page_locked"' in r.text


async def test_no_one_time_link_without_the_page_key(desk):
    r = await desk.page.get("/login/link", headers={"Authorization": "Bearer not-the-key"})
    bare = await desk.page.get("/login/link")

    assert r.status_code == 401
    assert bare.status_code == 401
    assert r.json() == {"error": LOCKED}


async def test_a_post_without_the_cookie_is_403(desk):
    async with desk.new_browser() as browser:
        r = await browser.post(REGENERATE, headers={"Origin": ORIGIN})
        login = await browser.post("/login", headers={"Origin": ORIGIN})

    assert r.status_code == 403
    assert r.json() == {"error": LOCKED}
    assert login.status_code == 403


async def test_a_post_without_the_page_origin_is_403_even_with_the_cookie(desk):
    async with desk.unlocked_browser() as browser:
        missing = await browser.post(REGENERATE)
        other_port = await browser.post(REGENERATE, headers={"Origin": "http://127.0.0.1:3000"})
        still_in = await browser.get("/")

    assert missing.status_code == 403
    assert missing.json() == {"error": msg("origin_not_allowed")}
    assert other_port.status_code == 403
    assert still_in.status_code == 200


async def test_regenerate_cuts_off_the_other_browsers_and_the_old_key(desk):
    old_key = desk.page_key()
    link_before = await desk.one_time_link()
    async with desk.unlocked_browser() as other, desk.unlocked_browser() as presser:
        r = await presser.post(REGENERATE, headers={"Origin": ORIGIN})
        other_page = await other.get("/")
        presser_page = await presser.get("/")
    old_key_link = await desk.page.get("/login/link", headers={"Authorization": f"Bearer {old_key}"})
    async with desk.new_browser() as late:
        late_open = await desk.open_link(late, link_before)

    assert r.status_code == 200
    assert other_page.status_code == 401
    assert 'data-code="page_locked"' in other_page.text
    assert presser_page.status_code == 200
    assert old_key_link.status_code == 401
    assert late_open.status_code == 401


async def test_after_regenerate_the_new_page_key_opens_the_page(desk):
    async with desk.unlocked_browser() as presser:
        await presser.post(REGENERATE, headers={"Origin": ORIGIN})

    async with desk.unlocked_browser() as browser:
        page = await browser.get("/")

    assert page.status_code == 200


async def test_a_one_time_link_can_lead_to_a_section_of_the_page(desk):
    bearer = {"Authorization": f"Bearer {desk.page_key()}"}
    url = (await desk.page.get("/login/link", params={"to": "conferme/7"}, headers=bearer)).json()["url"]
    odd = await desk.page.get("/login/link", params={"to": '");alert(1);("'}, headers=bearer)

    async with desk.new_browser() as browser:
        r = await desk.open_link(browser, url)

    assert r.status_code == 200
    assert 'location.replace("/#/conferme/7")' in r.text
    assert odd.status_code == 400
