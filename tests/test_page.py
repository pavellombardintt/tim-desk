async def test_healthz_answers_200_without_a_page_key_while_both_levels_are_down(desk):
    r = await desk.page.get("/healthz")

    assert r.status_code == 200
