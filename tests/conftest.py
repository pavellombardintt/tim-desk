"""The one seam of the Desk: its three listeners driven in-process, with fakes at the edge of the world."""

import asyncio
import contextlib
import json
from collections import deque
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path

import httpx
import pytest

from tim_desk.desk import AGENT_LANE_PORT, PAGE_PORT, USER_LANE_PORT, create_desk
from tim_desk.levels import Level1Up, Level2Up
from tim_desk.page_key import read_page_key

PAGE_ORIGIN = f"http://127.0.0.1:{PAGE_PORT}"


class FakeLevels:
    """Stands in for the levels supervisor: no strongSwan, no openconnect, no gcloud. Both levels start down; each
    login and each free check goes well unless a test queues another outcome (an exception of `tim_desk.levels`, or a
    result)."""

    def __init__(self):
        self.calls = []
        self.level1 = deque()
        self.level2 = deque()
        self.gcloud = deque()
        self.level1_checks = deque()
        self.level2_checks = deque()
        self.server_pin = "pin-sha256:abc="  # what the 2nd level server's certificate gives
        self.gcloud_url = "https://accounts.google.com/o/oauth2/auth?client_id=prova"

    def names(self):
        return [name for name, _ in self.calls]

    @staticmethod
    def _outcome(queue, default):
        outcome = queue.popleft() if queue else default
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    async def level1_check(self, **settings):
        self.calls.append(("level1_check", settings))
        return self._outcome(self.level1_checks, None)

    async def level2_check(self, **settings):
        self.calls.append(("level2_check", settings))
        return self._outcome(self.level2_checks, self.server_pin)

    async def level1_up(self, **settings):
        self.calls.append(("level1_up", settings))
        return self._outcome(self.level1, Level1Up(address="10.200.0.7"))

    async def level1_down(self):
        self.calls.append(("level1_down", {}))

    async def level2_up(self, **settings):
        self.calls.append(("level2_up", settings))
        return self._outcome(self.level2, Level2Up())

    async def level2_down(self):
        self.calls.append(("level2_down", {}))

    async def gcloud_login_start(self, **settings):
        self.calls.append(("gcloud_login_start", settings))
        return self.gcloud_url

    async def gcloud_login_finish(self, code):
        self.calls.append(("gcloud_login_finish", {"code": code}))
        return self._outcome(self.gcloud, "utente@example.test")

    async def gcloud_login_cancel(self):
        self.calls.append(("gcloud_login_cancel", {}))


class FakeUpstreams(httpx.AsyncBaseTransport):
    """The TIM hosts the Desk calls out to. A host answers only once a test gives it a handler."""

    def __init__(self):
        self.hosts = {}

    def add(self, host, handler):
        self.hosts[host] = handler

    async def handle_async_request(self, request):
        handler = self.hosts.get(request.url.host)
        if handler is None:
            raise httpx.ConnectError(f"no fake upstream for {request.url.host}", request=request)
        return handler(request)


class FakeClock:
    """Time that moves only when a test says so."""

    def __init__(self, start=1_800_000_000.0):
        self.t = start

    def now(self):
        return self.t

    def advance(self, seconds):
        self.t += seconds


@dataclass
class Harness:
    levels: FakeLevels
    upstreams: FakeUpstreams
    clock: FakeClock
    page: httpx.AsyncClient
    agent_lane: httpx.AsyncClient
    user_lane: httpx.AsyncClient
    secrets_dir: Path
    new_browser: Callable[[], httpx.AsyncClient]
    page_app: object
    stop: Callable[[], Awaitable[None]]  # what __main__ does on SIGTERM, once the listeners are closed

    def page_key(self):
        # What the wrapper and the "Apri TIM Desk" shortcut get with `podman exec`.
        return read_page_key(self.secrets_dir)

    async def one_time_link(self):
        r = await self.page.get("/login/link", headers={"Authorization": f"Bearer {self.page_key()}"})
        assert r.status_code == 200
        return r.json()["url"]

    @staticmethod
    async def open_link(browser, url):
        assert url.startswith(PAGE_ORIGIN + "/login?code=")
        return await browser.get(url.removeprefix(PAGE_ORIGIN))

    @contextlib.asynccontextmanager
    async def unlocked_browser(self):
        async with self.new_browser() as browser:
            await self.open_link(browser, await self.one_time_link())
            yield browser

    @contextlib.asynccontextmanager
    async def event_stream(self, browser):
        stream = EventStream(self.page_app, "/api/stream", dict(browser.cookies))
        try:
            yield stream
        finally:
            await stream.close()


def _client(app, port):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=f"http://127.0.0.1:{port}")


class EventStream:
    """A browser's EventSource on the page: httpx's ASGI transport waits for the whole body, a stream never ends."""

    def __init__(self, app, path, cookies):
        self.status = None
        self._events = asyncio.Queue()
        self._buffer = ""
        self._gone = asyncio.Event()
        cookie = "; ".join(f"{k}={v}" for k, v in cookies.items())
        scope = {
            "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "GET", "scheme": "http",
            "path": path, "raw_path": path.encode(), "query_string": b"", "root_path": "",
            "headers": [(b"host", f"127.0.0.1:{PAGE_PORT}".encode()), (b"cookie", cookie.encode())],
            "client": ("127.0.0.1", 50000), "server": ("127.0.0.1", PAGE_PORT),
        }  # fmt: skip
        self._task = asyncio.create_task(app(scope, self._receive, self._send))

    async def _receive(self):
        await self._gone.wait()
        return {"type": "http.disconnect"}

    async def _send(self, message):
        if message["type"] == "http.response.start":
            self.status = message["status"]
            return
        self._buffer += message.get("body", b"").decode()
        while "\n\n" in self._buffer:
            block, self._buffer = self._buffer.split("\n\n", 1)
            fields = dict(line.split(": ", 1) for line in block.splitlines() if line and not line.startswith(":"))
            if fields:
                self._events.put_nowait((fields.get("event", "message"), json.loads(fields["data"])))
        if not message.get("more_body", False):
            self._events.put_nowait(None)

    async def next(self, timeout=2):
        """The next (event, data), or None once the Desk has closed the stream."""
        return await asyncio.wait_for(self._events.get(), timeout)

    async def close(self):
        self._gone.set()
        await asyncio.wait_for(self._task, 2)


@pytest.fixture
async def desk(tmp_path):
    levels, upstreams, clock = FakeLevels(), FakeUpstreams(), FakeClock()
    d = create_desk(
        levels=levels, upstreams=upstreams, clock=clock, secrets_dir=tmp_path, config_dir=tmp_path / "config"
    )
    async with contextlib.AsyncExitStack() as stack:
        page = await stack.enter_async_context(_client(d.page, PAGE_PORT))
        agent = await stack.enter_async_context(_client(d.agent_lane, AGENT_LANE_PORT))
        user = await stack.enter_async_context(_client(d.user_lane, USER_LANE_PORT))

        def new_browser():
            return _client(d.page, PAGE_PORT)

        yield Harness(levels, upstreams, clock, page, agent, user, tmp_path, new_browser, d.page, d.stop)
