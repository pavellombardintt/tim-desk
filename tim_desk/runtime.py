"""The postman-runtime of the Calls section: node with `container/calls/run.js`, one process per send, so that the
collection's scripts run as in Postman. Its request leaves through the proxy it is given: the user lane."""

import asyncio
import json
import logging
import os

from tim_desk.messages import msg

RUNNER = os.environ.get("TIM_DESK_CALLS_RUNNER", "/opt/desk/calls/run.js")
# Beyond the request's own timeout: node's start and the scripts.
GRACE = 40

log = logging.getLogger("tim_desk.runtime")


def _failed(error):
    return {"request": None, "response": None, "console": [], "environment": {}, "error": error}


class PostmanRuntime:
    def __init__(self, runner=RUNNER, node="node"):
        self._runner = runner
        self._node = node

    async def run(self, *, collection, environment, proxy, timeout):
        """`timeout` in ms, for the request. The result as run.js gives it."""
        job = {"collection": collection, "environment": environment, "proxy": proxy, "timeout": timeout}
        try:
            proc = await asyncio.create_subprocess_exec(
                self._node, self._runner, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )  # fmt: skip
        except OSError as e:
            return _failed(msg("runtime_not_started", detail=str(e)))
        try:
            out, err = await asyncio.wait_for(proc.communicate(json.dumps(job).encode()), timeout / 1000 + GRACE)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            return _failed(msg("runtime_timeout", seconds=timeout // 1000 + GRACE))
        except asyncio.CancelledError:
            proc.kill()
            raise
        try:
            return json.loads(out)
        except ValueError:
            tail = err.decode(errors="replace").strip()[-500:]
            log.warning("postman-runtime gave no result", extra={"pino": {"exitCode": proc.returncode, "stderr": tail}})
            return _failed(msg("runtime_exited", code=proc.returncode, detail=tail or msg("runtime_no_result")))
