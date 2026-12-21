"""Runs the Desk: the page, the agent lane, the user lane and its forwards in one process, until SIGTERM or SIGINT."""

import asyncio
import contextlib
import logging
import os
import signal
import socket
import sys

import httpx
import uvicorn

from tim_desk.clock import SystemClock
from tim_desk.configuration import CONFIG_DIR
from tim_desk.desk import AGENT_LANE_PORT, PAGE_PORT, USER_LANE_PORT, create_desk
from tim_desk.levels import LevelsSupervisor
from tim_desk.levels_log import LOGGER as LEVELS_LOGGER
from tim_desk.log import setup as setup_log
from tim_desk.runtime import PostmanRuntime
from tim_desk.secrets_file import SECRETS_DIR
from tim_desk.user_lane import Network, serve

LEVELS_STOP_TIMEOUT = 20  # under the container's --stop-timeout of 30 s, which ends in SIGKILL

log = logging.getLogger("tim_desk")


class _Server(uvicorn.Server):
    # Two servers in one process: the signals are handled once, in main(), not by each server.
    @contextlib.contextmanager
    def capture_signals(self):
        yield


def _bind_address():
    bind = os.environ.get("TIM_DESK_BIND", "127.0.0.1")
    # In the container: only its address on the podman network, where the wrapper publishes the ports on the host's
    # 127.0.0.1. Never an address a level adds later, which the TIM network could reach.
    return socket.gethostbyname(socket.gethostname()) if bind == "container" else bind


def _server(app, host, port):
    # No logging setup of uvicorn's own and no access log: its lines go through the pino root handler, and the
    # requests are logged by RequestLog.
    config = uvicorn.Config(
        app, host=host, port=port, lifespan="off", timeout_graceful_shutdown=5, log_config=None, access_log=False
    )
    return _Server(config)


async def main():
    # The origin the browser sees: the wrapper may publish the page on another host port than 8479.
    page_origin = os.environ.get("TIM_DESK_PAGE_ORIGIN", f"http://127.0.0.1:{PAGE_PORT}")
    host = _bind_address()
    desk = create_desk(
        levels=LevelsSupervisor(),
        # The TIM hosts' certificates are not verified, as in the VM: their private CA is not public and Kibana's
        # certificate does not even carry its host name.
        upstreams=httpx.AsyncHTTPTransport(verify=False),
        proxied=lambda proxy: httpx.AsyncHTTPTransport(proxy=proxy, verify=False),
        network=Network(),
        clock=SystemClock(),
        secrets_dir=SECRETS_DIR,
        config_dir=CONFIG_DIR,
        page_origin=page_origin,
        # The calls of the page leave through the user lane, as the user's own clients.
        runtime=PostmanRuntime(),
        user_lane_proxy=f"http://{host}:{USER_LANE_PORT}",
    )
    logging.getLogger(LEVELS_LOGGER).addHandler(desk.levels_log)
    servers = [
        _server(desk.page, host, PAGE_PORT),
        _server(desk.agent_lane, host, AGENT_LANE_PORT),
    ]
    # The user lane and its forwards are plain TCP: CONNECT opens a tunnel, a forward carries TLS untouched.
    lanes = [await serve(desk.user_lane.handle, host, USER_LANE_PORT)]
    for port, handler in desk.user_lane.forwards.items():
        lanes.append(await serve(handler, host, port))
    log.info("user lane on %d, forwards on %s", USER_LANE_PORT, ", ".join(map(str, desk.user_lane.forwards)) or "none")

    loop = asyncio.get_running_loop()

    def on_signal(sig, frame):
        log.info("got signal %d, closing the listeners", sig)
        loop.call_soon_threadsafe(desk.closing)
        for s in servers:
            s.should_exit = True
        for lane in lanes:
            lane.close()

    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, on_signal)

    watches = [asyncio.create_task(desk.watch_gcloud()), asyncio.create_task(desk.watch_calls())]
    await asyncio.gather(*(s.serve() for s in servers))
    for watch in watches:
        watch.cancel()
    log.info("listeners closed, stopping the levels")
    try:
        await asyncio.wait_for(desk.stop(), LEVELS_STOP_TIMEOUT)
    except TimeoutError:
        log.warning("the levels did not stop within %d s", LEVELS_STOP_TIMEOUT)
    log.info("exiting 0")


if __name__ == "__main__":
    setup_log()
    try:
        asyncio.run(main())
    except Exception:
        log.exception("the Desk stopped on an error")
        sys.exit(1)
