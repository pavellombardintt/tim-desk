"""The postman-runtime of the Chiamate section: node with `container/calls/run.js`, one process per send, so that the
collection's scripts run as in Postman. Its request leaves through the proxy it is given: the user lane."""

import asyncio
import json
import logging
import os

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
            return _failed(f"postman-runtime non parte: {e}")
        try:
            out, err = await asyncio.wait_for(proc.communicate(json.dumps(job).encode()), timeout / 1000 + GRACE)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            return _failed(f"postman-runtime non ha finito in {timeout // 1000 + GRACE} s")
        except asyncio.CancelledError:
            proc.kill()
            raise
        try:
            return json.loads(out)
        except ValueError:
            tail = err.decode(errors="replace").strip()[-500:]
            log.warning("postman-runtime gave no result", extra={"pino": {"exitCode": proc.returncode, "stderr": tail}})
            return _failed(f"postman-runtime è uscito con {proc.returncode}: {tail or 'nessun risultato'}")
