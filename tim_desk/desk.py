"""The Desk: three ASGI listeners over the levels supervisor, the TIM upstreams and the clock."""

from dataclasses import dataclass

import httpx
from starlette.applications import Starlette
from starlette.types import ASGIApp

from tim_desk.configuration import Configuration
from tim_desk.connection import Connection
from tim_desk.desk_secrets import DeskSecrets
from tim_desk.events import Events
from tim_desk.guided_setup import GuidedSetup
from tim_desk.log import RequestLog
from tim_desk.pac import CorporatePac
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
    connection: Connection
    upstreams: httpx.AsyncBaseTransport
    clock: object

    async def stop(self):
        await self.connection.stop()


def create_desk(*, levels, upstreams, clock, secrets_dir, config_dir, page_origin=f"http://127.0.0.1:{PAGE_PORT}"):
    events = Events()
    registro = Registro(clock, events)
    registro.add(DESK, "Desk avviato")
    desk_secrets = DeskSecrets(secrets_dir, clock)
    configuration = Configuration(config_dir)
    connection = Connection(
        levels=levels,
        registro=registro,
        events=events,
        desk_secrets=desk_secrets,
        configuration=configuration,
        pac=CorporatePac(upstreams, clock),
        clock=clock,
    )
    page = create_page(
        page_key=PageKey(secrets_dir),
        registro=registro,
        events=events,
        desk_secrets=desk_secrets,
        configuration=configuration,
        connection=connection,
        guided_setup=GuidedSetup(
            connection=connection, configuration=configuration, desk_secrets=desk_secrets, registro=registro,
            clock=clock, upstreams=upstreams,
        ),
        clock=clock,
        origin=page_origin,
    )
    return Desk(
        page=RequestLog(page, "page"),
        agent_lane=RequestLog(Starlette(), "agent lane"),
        user_lane=RequestLog(Starlette(), "user lane"),
        connection=connection,
        upstreams=upstreams,
        clock=clock,
    )
