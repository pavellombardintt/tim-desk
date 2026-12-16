"""Log lines in the pino JSON shape that the tool-dashboard formats, as TIM Release Desk and the ticket board write
them: one JSON object per line with level, time (ms), pid, hostname, name and msg; requests as an "incoming request"
and a "request completed" line sharing a reqId."""

import itertools
import json
import logging
import os
import re
import socket
import sys
import time
import traceback

LEVELS = {logging.DEBUG: 20, logging.INFO: 30, logging.WARNING: 40, logging.ERROR: 50, logging.CRITICAL: 60}
NAME = "desk"

log = logging.getLogger("tim_desk")
_request_ids = itertools.count(1)
_hostname = socket.gethostname()


class PinoFormatter(logging.Formatter):
    def format(self, record):
        entry = {
            "level": LEVELS.get(record.levelno, 30),
            "time": int(record.created * 1000),
            "pid": os.getpid(),
            "hostname": _hostname,
            "name": NAME,
            **getattr(record, "pino", {}),
            "msg": record.getMessage(),
        }
        if record.exc_info:
            exc = record.exc_info[1]
            entry["err"] = {
                "type": type(exc).__name__,
                "message": str(exc),
                "stack": "".join(traceback.format_exception(*record.exc_info)).rstrip(),
            }
        return json.dumps(entry, default=str, separators=(",", ":"))


def setup(stream=sys.stdout):
    handler = logging.StreamHandler(stream)
    handler.setFormatter(PinoFormatter())
    logging.basicConfig(level=logging.INFO, handlers=[handler], force=True)


def _base36(number):
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    out = ""
    while True:
        number, rem = divmod(number, 36)
        out = digits[rem] + out
        if number == 0:
            return out


def _url(scope):
    query = scope.get("query_string", b"").decode("latin-1")
    # The Desk's output ends up in logs the agent can read: a one-time link not opened yet must not be there.
    query = re.sub(r"(^|&)code=[^&]*", r"\1code=…", query)
    return scope["path"] + (f"?{query}" if query else "")


class RequestLog:
    """ASGI middleware: the two pino lines of each request, the way Fastify logs them."""

    def __init__(self, app, listener):
        self.app = app
        self.listener = listener

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        req_id = f"req-{_base36(next(_request_ids))}"
        headers = dict(scope.get("headers") or [])
        client = scope.get("client") or ("", 0)
        log.info(
            "incoming request",
            extra={"pino": {
                "listener": self.listener,
                "reqId": req_id,
                "req": {
                    "method": scope["method"],
                    "url": _url(scope),
                    "hostname": headers.get(b"host", b"").decode("latin-1"),
                    "remoteAddress": client[0],
                    "remotePort": client[1],
                },
            }},
        )  # fmt: skip
        started = time.perf_counter()
        status = None

        async def send_and_note(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, send_and_note)
        except Exception:
            log.exception("request failed", extra={"pino": {"listener": self.listener, "reqId": req_id}})
            raise
        log.info(
            "request completed",
            extra={"pino": {
                "listener": self.listener,
                "reqId": req_id,
                "res": {"statusCode": status},
                "responseTime": (time.perf_counter() - started) * 1000,
            }},
        )  # fmt: skip
