"""The Desk: three ASGI listeners over the levels supervisor, the TIM upstreams and the clock."""

from dataclasses import dataclass

import httpx
from starlette.applications import Starlette
from starlette.types import ASGIApp

from tim_desk.configuration import Configuration
from tim_desk.desk_secrets import DeskSecrets
from tim_desk.log import RequestLog
from tim_desk.page import create_page
from tim_desk.page_key import PageKey
from tim_desk.registro import DESK, Registro

PAGE_PORT = 8479
AGENT_LANE_PORT = 8480
USER_LANE_PORT = 8481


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


def create_desk(*, levels, upstreams, clock, secrets_dir, config_dir, page_origin=f"http://127.0.0.1:{PAGE_PORT}"):
    registro = Registro(clock)
    registro.add(DESK, "Desk avviato")
    page = create_page(
        page_key=PageKey(secrets_dir),
        registro=registro,
        desk_secrets=DeskSecrets(secrets_dir, clock),
        configuration=Configuration(config_dir),
        clock=clock,
        origin=page_origin,
    )
    return Desk(
        page=RequestLog(page, "page"),
        agent_lane=RequestLog(Starlette(), "agent lane"),
        user_lane=RequestLog(Starlette(), "user lane"),
        levels=levels,
        upstreams=upstreams,
        clock=clock,
    )
