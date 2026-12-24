import asyncio
import contextlib

from tim_desk.messages import msg

ORIGIN = "http://127.0.0.1:8479"
POST = {"Origin": ORIGIN}
CATALOG = [
    {"name": "git", "label": "Proxy git per GitLab TIM", "description": "…", "installed": False, "can_add": True},
    {"name": "kube", "label": "Contesti kube attraverso il Desk", "description": "…", "installed": True,
     "can_add": True},
]  # fmt: skip


@contextlib.asynccontextmanager
async def _helper(desk, outcome=lambda job: {"ok": True, "output": "fatto"}):
    """Plays host-helper.ps1 on the host: takes each job and answers it with the catalog after it."""
    jobs = []

    async def run():
        async with desk.new_browser() as host:
            key = {"Authorization": f"Bearer {desk.page_key()}"}
            while True:
                r = await host.get("/host/work", headers=key)
                if r.status_code == 204:
                    continue
                job = r.json()
                jobs.append(job)
                await host.post(f"/host/work/{job['id']}", json={**outcome(job), "clients": CATALOG}, headers=key)

    task = asyncio.create_task(run())
    try:
        yield jobs
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


async def _clients(browser):
    """The page's list, once the helper has shown up."""
    for _ in range(100):
        r = (await browser.get("/api/clients")).json()
        if r["helper"]:
            return r
        await asyncio.sleep(0.01)
    raise AssertionError("no helper")


async def test_without_the_helper_on_the_host_the_page_says_how_to_start_it(desk):
    async with desk.unlocked_browser() as browser:
        listed = (await browser.get("/api/clients")).json()
        r = await browser.post("/api/clients/add", json={"clients": ["git"]}, headers=POST)

    assert listed["helper"] is False
    assert listed["clients"] == []
    assert listed["message"] == r.json()["error"] == msg("host_no_helper")
    assert r.status_code == 503


async def test_the_page_sets_up_and_removes_clients_through_the_helper_on_the_host(desk):
    async with desk.unlocked_browser() as browser, _helper(desk) as jobs:
        listed = await _clients(browser)
        added = await browser.post("/api/clients/add", json={"clients": ["git", "kube"]}, headers=POST)
        removed = await browser.post("/api/clients/remove", json={"clients": ["kube"]}, headers=POST)
        rows = [r["message"] for r in (await browser.get("/api/activity")).json()["rows"]]

    assert listed == {"helper": True, "clients": CATALOG}
    assert [(j["action"], j["clients"]) for j in jobs] == [("list", []), ("add", ["git", "kube"]), ("remove", ["kube"])]
    assert added.json() == {"ok": True, "output": "fatto", "clients": CATALOG}
    assert removed.status_code == 200
    assert rows[-2:] == [
        msg("host_clients_configured", clients="git, kube"),
        msg("host_clients_removed", clients="kube"),
    ]


async def test_a_failure_on_the_host_comes_back_to_the_page_and_into_the_activity(desk):
    failing = lambda job: {"ok": job["action"] == "list", "output": "kube: kubectl non è nel PATH"}  # noqa: E731
    async with desk.unlocked_browser() as browser, _helper(desk, failing):
        await _clients(browser)
        r = await browser.post("/api/clients/add", json={"clients": ["kube"]}, headers=POST)
        rows = [r["message"] for r in (await browser.get("/api/activity")).json()["rows"]]

    assert r.json()["ok"] is False
    assert r.json()["output"] == "kube: kubectl non è nel PATH"
    assert rows[-1] == msg("host_clients_configure_failed", clients="kube")


async def test_the_host_side_wants_the_page_key_and_the_page_side_its_cookie(desk):
    async with desk.new_browser() as stranger:
        no_key = await stranger.get("/host/work")
        wrong_key = await stranger.get("/host/work", headers={"Authorization": "Bearer sbagliata"})
        page_side = await stranger.post("/api/clients/add", json={"clients": ["git"]}, headers=POST)

    assert no_key.status_code == wrong_key.status_code == 401
    assert page_side.status_code == 403


async def test_on_stop_the_helpers_wait_and_the_open_pages_stream_end_at_once(desk):
    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream, desk.new_browser() as host:
        await stream.next()
        poll = asyncio.create_task(host.get("/host/work", headers={"Authorization": f"Bearer {desk.page_key()}"}))
        await asyncio.sleep(0.05)
        desk.closing()
        answered = await asyncio.wait_for(poll, 1)
        end = await stream.next(timeout=1)

    assert answered.status_code == 204
    assert end is None


async def test_pick_folder_and_pick_file_go_through_the_helper_and_return_selected_path_or_none(desk):
    answers = {
        "pick-folder": {"ok": True, "path": "C:\\Users\\demo\\Postman\\collections", "output": ""},
        "pick-file": {"ok": True, "path": "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "output": ""},
    }
    outcome = lambda job: answers.get(job["action"], {"ok": True, "output": ""})  # noqa: E731
    async with desk.unlocked_browser() as browser, _helper(desk, outcome) as jobs:
        await _clients(browser)
        folder = await browser.post("/api/clients/pick-folder", json={}, headers=POST)
        exe = await browser.post("/api/clients/pick-file", json={}, headers=POST)

    assert folder.status_code == 200
    assert folder.json() == {"ok": True, "path": "C:\\Users\\demo\\Postman\\collections", "output": ""}
    assert exe.status_code == 200
    assert exe.json() == {
        "ok": True,
        "path": "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "output": "",
    }
    assert [j["action"] for j in jobs] == ["list", "pick-folder", "pick-file"]


async def test_pick_cancelled_returns_none_path_and_offline_helper_returns_503(desk):
    async with desk.unlocked_browser() as browser:
        offline = await browser.post("/api/clients/pick-folder", json={}, headers=POST)
    assert offline.status_code == 503
    assert offline.json()["error"] == msg("host_no_helper")

    cancelled = lambda job: {"ok": True, "path": None, "output": ""}  # noqa: E731
    async with desk.unlocked_browser() as browser, _helper(desk, cancelled):
        await _clients(browser)
        r = await browser.post("/api/clients/pick-file", json={}, headers=POST)

    assert r.status_code == 200
    assert r.json() == {"ok": True, "path": None, "output": ""}


async def test_pick_requires_page_key_cookie(desk):
    async with desk.new_browser() as stranger:
        r_folder = await stranger.post("/api/clients/pick-folder", json={}, headers=POST)
        r_file = await stranger.post("/api/clients/pick-file", json={}, headers=POST)

    assert r_folder.status_code == 403
    assert r_file.status_code == 403
