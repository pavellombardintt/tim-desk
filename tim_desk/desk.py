"""The Desk: three ASGI listeners over the levels supervisor, the TIM upstreams and the clock."""

from dataclasses import dataclass

import httpx
from starlette.applications import Starlette
from starlette.responses import PlainTextResponse
from starlette.routing import Route
from starlette.types import ASGIApp

PAGE_PORT = 8479
AGENT_LANE_PORT = 8480
USER_LANE_PORT = 8481


async def healthz(request):
    # Up as soon as the server is: the tool-dashboard reads "the Desk is running", whatever the levels.
    return PlainTextResponse("ok")


@dataclass
class Desk:
    page: ASGIApp
    agent_lane: ASGIApp
    user_lane: ASGIApp
    levels: object
    upstreams: httpx.AsyncBaseTransport
    clock: object

    async def stop(self):
        await self.levels.stop()


def create_desk(*, levels, upstreams, clock):
    return Desk(
        page=Starlette(routes=[Route("/healthz", healthz)]),
        agent_lane=Starlette(),
        user_lane=Starlette(),
        levels=levels,
        upstreams=upstreams,
        clock=clock,
    )
