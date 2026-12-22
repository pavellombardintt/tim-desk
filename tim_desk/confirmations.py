"""The confirmations: the agent lane requests the guard holds, each waiting for the user's Yes or No on the page, the
only place where they are answered. No answer within 2 minutes is a no (`expired`); the agent giving up before an
answer withdraws it. Decided ones stay for the Confirmations history, with what the agent got in the end.

An open page hears `pending` when one is asked, `resolved` when it closes and `settled` once the agent has its
answer; each carries the whole confirmation, with a `rev` that grows at every change of any of them. The notifier
on the host hears only `pending` and `resolved`, for its toasts."""

import asyncio
import itertools
from collections import deque

from tim_desk.messages import CodedError

WAIT = 120
# How a confirmation closed: the verdicts the agent gets, and withdrawn when the agent stopped waiting.
CONFIRMED, REFUSED, EXPIRED, WITHDRAWN = "confirmed", "refused", "expired", "withdrawn"
KEPT = 200  # decided confirmations kept for the history


class Closed(CodedError):
    def __init__(self, confirmation):
        super().__init__("confirmation_already_closed")
        self.confirmation = confirmation


class Confirmations:
    def __init__(self, clock, events):
        self._clock = clock
        self._events = events
        self._pending = {}  # id -> confirmation
        self._answers = {}  # id -> future of the answer
        self._decided = deque(maxlen=KEPT)
        self._ids = itertools.count(1)
        self._revs = itertools.count(1)

    def open(self, *, sentence, technical, request):
        """A new pending confirmation, on the page from now on. `request` is what the page shows on request: method,
        URL, headers, body, guard rule and caller, already masked."""
        now = self._clock.now()
        c = {
            "id": next(self._ids), "asked_at": now, "expires_at": now + WAIT, "sentence": sentence,
            "technical": technical, "request": request, "closed": None, "closed_at": None, "result": None,
        }  # fmt: skip
        self._pending[c["id"]] = c
        self._answers[c["id"]] = asyncio.get_running_loop().create_future()
        self._publish("pending", c)
        return c

    async def wait(self, c):
        """Until the user answers, at most WAIT seconds from when it was asked; cancelled, it is withdrawn."""
        answer = self._answers.get(c["id"])
        if answer is None:
            return c
        expiry = asyncio.ensure_future(self._clock.sleep_until(c["expires_at"]))
        try:
            await asyncio.wait({answer, expiry}, return_when=asyncio.FIRST_COMPLETED)
        finally:
            expiry.cancel()
            if not answer.done():
                self._close(c, EXPIRED if expiry.done() and not expiry.cancelled() else WITHDRAWN)
        return c

    def answer(self, id_, yes):
        """The user's Yes or No; Closed if it is closed already, KeyError if the Desk does not know it."""
        c = self._pending.get(id_)
        if c is None:
            raise Closed(self.get(id_))
        self._close(c, CONFIRMED if yes else REFUSED)
        return c

    def settle(self, c, verdict, status, reason):
        """What the agent got in the end, for the history."""
        c["result"] = {"verdict": verdict, "status": status, "reason": reason}
        self._publish("settled", c)

    def get(self, id_):
        c = self._pending.get(id_) or next((d for d in self._decided if d["id"] == id_), None)
        if c is None:
            raise KeyError(id_)
        return c

    def snapshot(self):
        return {"now": self._clock.now(), "pending": list(self._pending.values()), "decided": list(self._decided)}

    def _close(self, c, how):
        del self._pending[c["id"]]
        c["closed"], c["closed_at"] = how, self._clock.now()
        self._decided.appendleft(c)
        answer = self._answers.pop(c["id"])
        if not answer.done():
            answer.set_result(how)
        self._publish("resolved", c)

    def _publish(self, event, c):
        c["rev"] = next(self._revs)
        # A copy: the stream sends it later, when the confirmation may have changed again.
        self._events.publish(event, dict(c))
