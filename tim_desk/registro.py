"""The Registro: one store, in time order, for the Desk's events, agent lane requests, user lane connections and,
later, calls. Never bodies, never secret values."""

import itertools
from collections import deque

LIMIT = 10_000

DESK = "desk"
AGENT_LANE = "agent lane"
USER_LANE = "user lane"


class Registro:
    def __init__(self, clock, events):
        self._clock = clock
        self._events = events
        self._rows = deque(maxlen=LIMIT)
        self._ids = itertools.count(1)

    def add(self, kind, text, **details):
        row = {"id": next(self._ids), "at": self._clock.now(), "kind": kind, "text": text, **details}
        self._rows.append(row)
        self._events.publish("registro", row)
        return row

    def rows(self):
        return list(self._rows)
