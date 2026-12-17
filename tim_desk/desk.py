"""The Desk: the page and the agent lane (ASGI) and the user lane with its forwards (TCP), over the levels supervisor,
the TIM upstreams, the network and the clock."""

from dataclasses import dataclass

import httpx
from starlette.applications import Starlette
from starlette.types import ASGIApp

from tim_desk.configuration import Configuration
from tim_desk.connection import Connection
from tim_desk.desk_secrets import DeskSecrets
from tim_desk.events import Events
from tim_desk.guided_setup import GuidedSetup
from tim_desk.host_clients import HostClients
from tim_desk.log import RequestLog
from tim_desk.pac import CorporatePac
from tim_desk.page import create_page
from tim_desk.page_key import PageKey
from tim_desk.registro import DESK, Registro
from tim_desk.user_lane import UserLane

PAGE_PORT = 8479
AGENT_LANE_PORT = 8480
USER_LANE_PORT = 8481


@dataclass
class Desk:
    page: ASGIApp
    agent_lane: ASGIApp
    user_lane: UserLane  # its `handle` listens on 8481, each of its `forwards` on its port
    connection: Connection
    upstreams: httpx.AsyncBaseTransport
    clock: object
    events: Events
    host_clients: HostClients

    def closing(self):
        """On SIGTERM, first: the requests that wait (an open page's stream, the helper's poll) end now, so the
        listeners close without waiting for them."""
        self.events.close()
        self.host_clients.close()

    async def stop(self):
        await self.connection.stop()


def create_desk(
    *, levels, upstreams, network, clock, secrets_dir, config_dir, page_origin=f"http://127.0.0.1:{PAGE_PORT}"
):
    events = Events()
    registro = Registro(clock, events)
    registro.add(DESK, "Desk avviato")
    desk_secrets = DeskSecrets(secrets_dir, clock)
    configuration = Configuration(config_dir)
    pac = CorporatePac(upstreams, clock)
    host_clients = HostClients(registro, clock)
    connection = Connection(
        levels=levels,
        registro=registro,
        events=events,
        desk_secrets=desk_secrets,
        configuration=configuration,
        pac=pac,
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
        host_clients=host_clients,
        clock=clock,
        origin=page_origin,
    )
    return Desk(
        page=RequestLog(page, "page"),
        agent_lane=RequestLog(Starlette(), "agent lane"),
        user_lane=UserLane(
            connection=connection, configuration=configuration, pac=pac, levels=levels, network=network,
            registro=registro, clock=clock,
        ),  # fmt: skip
        connection=connection,
        upstreams=upstreams,
        clock=clock,
        events=events,
        host_clients=host_clients,
    )
