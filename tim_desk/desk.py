"""The Desk: the page and the agent lane (ASGI) and the user lane with its forwards (TCP), over the levels supervisor,
the TIM upstreams, the network, the postman-runtime of the calls, the host's folders and the clock."""

import asyncio
import logging
from dataclasses import dataclass

import httpx
from starlette.types import ASGIApp

from tim_desk import guard
from tim_desk.agent_lane import AgentLane
from tim_desk.call_history import CallHistory
from tim_desk.calls import Calls
from tim_desk.configuration import Configuration
from tim_desk.confirmations import Confirmations
from tim_desk.connection import Connection
from tim_desk.desk_secrets import DeskSecrets
from tim_desk.events import Events
from tim_desk.guided_setup import GuidedSetup
from tim_desk.host_clients import HostClients
from tim_desk.levels_log import LevelsLog
from tim_desk.log import RequestLog
from tim_desk.pac import CorporatePac
from tim_desk.page import create_page
from tim_desk.page_key import PageKey
from tim_desk.postman_files import PostmanFiles, mounted
from tim_desk.activity import DESK, Activity
from tim_desk.messages import msg
from tim_desk.transaction_path import TransactionPaths
from tim_desk.under_review import UnderReview
from tim_desk.user_lane import UserLane

PAGE_PORT = 8479
AGENT_LANE_PORT = 8480
USER_LANE_PORT = 8481
# How often the Desk asks gcloud whether its login still holds, so that the page shows an expiry nobody ran into.
GCLOUD_CHECK = 300
# How often the Desk looks at the Postman files, so that an open page shows a change on disk.
CALLS_CHECK = 2

log = logging.getLogger("tim_desk")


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
    postman_files: PostmanFiles
    levels_log: LevelsLog  # a logging handler: whoever runs the Desk adds it to the `tim_desk.levels` logger

    def closing(self):
        """On SIGTERM, first: the requests that wait (an open page's stream, the helper's poll) end now, so the
        listeners close without waiting for them."""
        self.events.close()
        self.host_clients.close()

    async def stop(self):
        await self.connection.stop()

    async def watch_gcloud(self, every=GCLOUD_CHECK):
        """Until cancelled: every `every` seconds, the gcloud check of the Connection."""
        while True:
            await asyncio.sleep(every)
            try:
                await self.connection.check_gcloud()
            except Exception:
                log.exception("the gcloud check failed")

    async def watch_calls(self, every=CALLS_CHECK):
        """Until cancelled: tells an open page when a Postman file is added, removed or written."""
        seen = await asyncio.to_thread(self.postman_files.fingerprint)
        while True:
            await asyncio.sleep(every)
            try:
                now = await asyncio.to_thread(self.postman_files.fingerprint)
            except Exception:
                log.exception("the Postman files check failed")
                continue
            if now != seen:
                seen = now
                self.events.publish("calls", {})


def create_desk(
    *, levels, upstreams, proxied, network, clock, secrets_dir, config_dir, runtime, user_lane_proxy,
    page_origin=f"http://127.0.0.1:{PAGE_PORT}", own_hosts=None, host_folder=mounted,
):
    """`upstreams` is the transport towards the TIM hosts, `proxied(proxy_url)` one through a corporate proxy;
    `runtime` the postman-runtime of the calls, which go out through the user lane at `user_lane_proxy`;
    `host_folder(path)` where a folder of the host is in the container; `own_hosts` the container's own names and
    addresses (found from its host name if not given)."""
    events = Events()
    confirmations = Confirmations(clock, events)
    desk_secrets = DeskSecrets(secrets_dir, clock)
    activity = Activity(clock, events, desk_secrets.mask)
    activity.add(DESK, msg("desk_started"))
    levels_log = LevelsLog(clock, events, desk_secrets.mask)
    configuration = Configuration(config_dir)
    pac = CorporatePac(upstreams, clock)
    host_clients = HostClients(activity, clock)
    postman_files = PostmanFiles(configuration, config_dir, host_folder)
    under_review = UnderReview(events)
    calls = Calls(
        files=postman_files, configuration=configuration, desk_secrets=desk_secrets, runtime=runtime,
        proxy=user_lane_proxy, history=CallHistory(secrets_dir, clock), under_review=under_review,
        activity=activity, clock=clock, secrets_dir=secrets_dir,
    )  # fmt: skip
    connection = Connection(
        levels=levels,
        activity=activity,
        events=events,
        desk_secrets=desk_secrets,
        configuration=configuration,
        pac=pac,
        clock=clock,
    )
    page = create_page(
        page_key=PageKey(secrets_dir),
        activity=activity,
        events=events,
        desk_secrets=desk_secrets,
        configuration=configuration,
        connection=connection,
        levels_log=levels_log,
        confirmations=confirmations,
        guided_setup=GuidedSetup(
            connection=connection, configuration=configuration, desk_secrets=desk_secrets, activity=activity,
            clock=clock, upstreams=upstreams,
        ),
        host_clients=host_clients,
        calls=calls,
        under_review=under_review,
        transaction_paths=TransactionPaths(
            configuration=configuration, desk_secrets=desk_secrets, connection=connection, proxy=user_lane_proxy,
            clock=clock,
        ),
        clock=clock,
        origin=page_origin,
    )
    return Desk(
        page=RequestLog(page, "page"),
        agent_lane=RequestLog(
            AgentLane(
                connection=connection, configuration=configuration, desk_secrets=desk_secrets,
                confirmations=confirmations, upstreams=upstreams, proxied=proxied, activity=activity, clock=clock,
                own_hosts=own_hosts if own_hosts is not None else guard.own_hosts(),
            ),
            "agent lane",
        ),  # fmt: skip
        user_lane=UserLane(
            connection=connection, configuration=configuration, pac=pac, levels=levels, network=network,
            activity=activity, clock=clock,
        ),  # fmt: skip
        connection=connection,
        upstreams=upstreams,
        clock=clock,
        events=events,
        host_clients=host_clients,
        postman_files=postman_files,
        levels_log=levels_log,
    )
