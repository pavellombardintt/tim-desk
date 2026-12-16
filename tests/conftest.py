"""The one seam of the Desk: its three listeners driven in-process, with fakes at the edge of the world."""

from dataclasses import dataclass

import httpx
import pytest

from tim_desk.desk import AGENT_LANE_PORT, PAGE_PORT, USER_LANE_PORT, create_desk


class FakeLevels:
    """Stands in for the levels supervisor: no strongSwan, no openconnect, no gcloud. Both levels start down."""

    def __init__(self):
        self.stopped = False

    async def stop(self):
        self.stopped = True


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


def _client(app, port):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=f"http://127.0.0.1:{port}")


@pytest.fixture
async def desk():
    levels, upstreams, clock = FakeLevels(), FakeUpstreams(), FakeClock()
    d = create_desk(levels=levels, upstreams=upstreams, clock=clock)
    async with (
        _client(d.page, PAGE_PORT) as page,
        _client(d.agent_lane, AGENT_LANE_PORT) as agent,
        _client(d.user_lane, USER_LANE_PORT) as user,
    ):
        yield Harness(levels, upstreams, clock, page, agent, user)
