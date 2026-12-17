"""The clients on the host (the Start menu, git, kube, the TIM Desk browser profiles), set up from the page. The Desk
cannot touch the host from its container: host-helper.ps1, started by the wrapper on the host and holding the page key,
takes one job at a time from here, runs desk-clients.ps1 and gives back how it went with the clients' state after it.
The agent never holds the page key, so it cannot ask for a job."""

import asyncio
import itertools
import re
from collections import deque

from tim_desk.registro import DESK

POLL_WAIT = 25  # a helper's poll waits this long for a job before answering "nothing"
JOB_TIMEOUT = 180  # kube asks gcloud, through the Desk, for each cluster
SEEN_FOR = 60  # a helper that polled this recently is there
OUTPUT_LIMIT = 20_000
ACTIONS = ("list", "add", "remove")
NO_HELPER = (
    "Sull'host non c'è l'aiutante di TIM Desk: parte con il Desk quando lo avvii da Start > TIM Desk > Avvia TIM Desk "
    "o dalla tool-dashboard. Altrimenti lancia scripts\\desk-clients.ps1 da PowerShell."
)
_NAME = re.compile(r"[a-z0-9-]+")
_CLIENT_KEYS = {"name": str, "label": str, "description": str, "installed": bool, "can_add": bool}


class HostError(Exception):
    """No helper on the host, or it did not answer: nothing was done."""


class HostClients:
    def __init__(self, registro, clock):
        self._registro = registro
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
        """Runs one job on the host; returns {ok, output, clients}."""
        if action not in ACTIONS:
            raise ValueError(f"Nessuna azione {action!r}")
        clients = list(clients)
        if action != "list" and (not clients or not all(isinstance(c, str) and _NAME.fullmatch(c) for c in clients)):
            raise ValueError("Scegli almeno un client")
        if not self.present():
            raise HostError(NO_HELPER)
        async with self._lock:
            job = {"id": next(self._ids), "action": action, "clients": clients}
            done = asyncio.get_running_loop().create_future()
            self._waiting[job["id"]] = done
            self._pending.append(job)
            self._arrived.set()
            try:
                result = await asyncio.wait_for(done, JOB_TIMEOUT)
            except TimeoutError:
                # Never run later a job the page has given up on.
                if job in self._pending:
                    self._pending.remove(job)
                raise HostError(f"L'aiutante sull'host non ha risposto in {JOB_TIMEOUT} s") from None
            finally:
                self._waiting.pop(job["id"], None)
        if action == "add":
            self._record(result, "Client configurati sull'host", "configurazione", clients)
        elif action == "remove":
            self._record(result, "Client rimossi dall'host", "rimozione", clients)
        return result

    def _record(self, result, done, what, clients):
        names = ", ".join(clients)
        text = f"{done}: {names}" if result["ok"] else f"Client sull'host: {what} non riuscita ({names})"
        self._registro.add(DESK, text)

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
        done = self._waiting.get(job_id)
        if done is None or done.done():
            return False
        done.set_result(_clean(result))
        return True


def _clean(result):
    clients = result.get("clients") if isinstance(result.get("clients"), list) else []
    return {
        "ok": result.get("ok") is True,
        "output": str(result.get("output") or "")[-OUTPUT_LIMIT:],
        "clients": [
            {k: c.get(k) if isinstance(c.get(k), t) else t() for k, t in _CLIENT_KEYS.items()}
            for c in clients if isinstance(c, dict)
        ],  # fmt: skip
    }
