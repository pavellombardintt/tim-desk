"""Runs the Desk: the page, the agent lane and the user lane in one process, until SIGTERM or SIGINT."""

import asyncio
import contextlib
import logging
import os
import re
import signal
import socket
import sys

import httpx
import uvicorn

from tim_desk.clock import SystemClock
from tim_desk.desk import AGENT_LANE_PORT, PAGE_PORT, USER_LANE_PORT, create_desk
from tim_desk.levels import LevelsSupervisor
from tim_desk.page_key import SECRETS_DIR

LEVELS_STOP_TIMEOUT = 20  # under the container's --stop-timeout of 30 s, which ends in SIGKILL

log = logging.getLogger("tim_desk")


class _Server(uvicorn.Server):
    # Three servers in one process: the signals are handled once, in main(), not by each server.
    @contextlib.contextmanager
    def capture_signals(self):
        yield


def _bind_address():
    bind = os.environ.get("TIM_DESK_BIND", "127.0.0.1")
    # In the container: only its address on the podman network, where the wrapper publishes the ports on the host's
    # 127.0.0.1. Never an address a level adds later, which the TIM network could reach.
    return socket.gethostbyname(socket.gethostname()) if bind == "container" else bind


def _server(app, host, port):
    return _Server(uvicorn.Config(app, host=host, port=port, lifespan="off", timeout_graceful_shutdown=5))


class _HideOneTimeCodes(logging.Filter):
    # The container's output ends up in logs the agent can read: a one-time link not opened yet must not be there.
    def filter(self, record):
        if isinstance(record.args, tuple):
            record.args = tuple(re.sub(r"code=[^&\s]+", "code=…", a) if isinstance(a, str) else a for a in record.args)
        return True


async def main():
    # The origin the browser sees: the wrapper may publish the page on another host port than 8479.
    page_origin = os.environ.get("TIM_DESK_PAGE_ORIGIN", f"http://127.0.0.1:{PAGE_PORT}")
    desk = create_desk(
        levels=LevelsSupervisor(),
        upstreams=httpx.AsyncHTTPTransport(),
        clock=SystemClock(),
        secrets_dir=SECRETS_DIR,
        page_origin=page_origin,
    )
    host = _bind_address()
    servers = [
        _server(desk.page, host, PAGE_PORT),
        _server(desk.agent_lane, host, AGENT_LANE_PORT),
        _server(desk.user_lane, host, USER_LANE_PORT),
    ]
    # After the servers: each uvicorn.Config sets up its loggers again.
    logging.getLogger("uvicorn.access").addFilter(_HideOneTimeCodes())

    def on_signal(sig, frame):
        log.info("got signal %d, closing the listeners", sig)
        for s in servers:
            s.should_exit = True

    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, on_signal)

    await asyncio.gather(*(s.serve() for s in servers))
    log.info("listeners closed, stopping the levels")
    try:
        await asyncio.wait_for(desk.stop(), LEVELS_STOP_TIMEOUT)
    except TimeoutError:
        log.warning("the levels did not stop within %d s", LEVELS_STOP_TIMEOUT)
    log.info("exiting 0")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, stream=sys.stdout, format="%(asctime)s [desk] %(message)s")
    asyncio.run(main())
