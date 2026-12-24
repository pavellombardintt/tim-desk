"""The clients on the host (the Start menu, git, kube, the TIM Desk browser profiles), set up from the page. The Desk
cannot touch the host from its container: host-helper.ps1, started by the wrapper on the host and holding the page key,
takes one job at a time from here, runs desk-clients.ps1 and gives back how it went with the clients' state after it.
The agent never holds the page key, so it cannot ask for a job."""

import asyncio
import itertools
import re
from collections import deque

from tim_desk.activity import DESK
from tim_desk.messages import CodedError, msg

POLL_WAIT = 25  # a helper's poll waits this long for a job before answering "nothing"
JOB_TIMEOUT = 180  # kube asks gcloud, through the Desk, for each cluster
SEEN_FOR = 60  # a helper that polled this recently is there
OUTPUT_LIMIT = 20_000
PICK_ACTIONS = ("pick-folder", "pick-file")
ACTIONS = ("list", "add", "remove", *PICK_ACTIONS)
NO_HELPER = msg("host_no_helper")
_NAME = re.compile(r"[a-z0-9-]+")
_CLIENT_KEYS = {"name": str, "label": str, "description": str, "installed": bool, "can_add": bool}


class HostError(CodedError):
    """No helper on the host, or it did not answer: nothing was done."""


class HostInputError(CodedError, ValueError):
    """Invalid action or client selection from the page."""


class HostClients:
    def __init__(self, activity, clock):
        self._activity = activity
        self._clock = clock
        self._pending = deque()
        self._arrived = asyncio.Event()
        self._waiting = {}  # job id -> future of its result
        self._ids = itertools.count(1)
        self._polling = 0
        self._seen = None
        self._closed = False
        self._lock = asyncio.Lock()

    def present(self):
        return self._polling > 0 or (self._seen is not None and self._clock.now() - self._seen < SEEN_FOR)

    def close(self):
        """The Desk is stopping: a helper's wait ends now, not at POLL_WAIT."""
        self._closed = True
        self._arrived.set()

    # ---- the page's side ----

    async def run(self, action, clients=()):
        """Runs one job on the host; returns {ok, output, clients} or {ok, path, output} for pick jobs."""
        if action not in ACTIONS:
            raise HostInputError("host_unknown_action", action=action)
        clients = [] if action in ("list", *PICK_ACTIONS) else list(clients)
        if action in ("add", "remove") and (not clients or not all(isinstance(c, str) and _NAME.fullmatch(c) for c in clients)):
            raise HostInputError("host_pick_client")
        if not self.present():
            raise HostError(NO_HELPER)
        async with self._lock:
            job = {"id": next(self._ids), "action": action, "clients": clients}
            done = asyncio.get_running_loop().create_future()
            self._waiting[job["id"]] = (done, action)
            self._pending.append(job)
            self._arrived.set()
            try:
                result = await asyncio.wait_for(done, JOB_TIMEOUT)
            except TimeoutError:
                # Never run later a job the page has given up on.
                if job in self._pending:
                    self._pending.remove(job)
                raise HostError("host_helper_timeout", seconds=JOB_TIMEOUT) from None
            finally:
                self._waiting.pop(job["id"], None)
        if action == "add":
            code = "host_clients_configured" if result["ok"] else "host_clients_configure_failed"
            self._activity.add(DESK, msg(code, clients=", ".join(clients)))
        elif action == "remove":
            code = "host_clients_removed" if result["ok"] else "host_clients_remove_failed"
            self._activity.add(DESK, msg(code, clients=", ".join(clients)))
        return result

    # ---- the helper's side ----

    async def next_job(self):
        """The next job for the helper, or None after POLL_WAIT."""
        self._polling += 1
        try:
            deadline = asyncio.get_running_loop().time() + POLL_WAIT
            while not self._pending:
                if self._closed:
                    return None
                self._arrived.clear()
                left = deadline - asyncio.get_running_loop().time()
                if left <= 0:
                    return None
                try:
                    await asyncio.wait_for(self._arrived.wait(), left)
                except TimeoutError:
                    return None
            return self._pending.popleft()
        finally:
            self._polling -= 1
            self._seen = self._clock.now()

    def finish(self, job_id, result):
        """The helper's answer to a job; False when no one waits for it any more."""
        entry = self._waiting.get(job_id)
        if entry is None:
            return False
        done, action = entry
        if done.done():
            return False
        done.set_result(_clean(result, action))
        return True


def _clean(result, action):
    output = str(result.get("output") or "")[-OUTPUT_LIMIT:]
    if action in PICK_ACTIONS:
        raw_path = result.get("path")
        path = raw_path.strip() if isinstance(raw_path, str) and raw_path.strip() else None
        return {"ok": result.get("ok") is True, "path": path, "output": output}
    clients = result.get("clients") if isinstance(result.get("clients"), list) else []
    return {
        "ok": result.get("ok") is True,
        "output": output,
        "clients": [
            {k: c.get(k) if isinstance(c.get(k), t) else t() for k, t in _CLIENT_KEYS.items()}
            for c in clients if isinstance(c, dict)
        ],  # fmt: skip
    }
