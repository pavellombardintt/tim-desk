"""The Registro: one store, in time order, for the Desk's events, agent lane requests, user lane connections and the
calls sent from the page. Never bodies, never secret values: every text that enters it goes through the Desk secrets'
masks."""

import itertools
from collections import deque

LIMIT = 10_000

DESK = "desk"
AGENT_LANE = "agent lane"
USER_LANE = "user lane"
CALLS = "call"


class Registro:
    def __init__(self, clock, events, mask):
        self._clock = clock
        self._events = events
        self._mask = mask
        self._rows = deque(maxlen=LIMIT)
        self._ids = itertools.count(1)

    def add(self, kind, text, **details):
        details = {k: self._mask(v) if isinstance(v, str) else v for k, v in details.items()}
        row = {"id": next(self._ids), "at": self._clock.now(), "kind": kind, "text": self._mask(text), **details}
        self._rows.append(row)
        self._events.publish("registro", row)
        return row

    def rows(self):
        return list(self._rows)
