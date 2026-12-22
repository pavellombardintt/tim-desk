"""The Activity: one store, in time order, for the Desk's events, agent lane requests, user lane connections and the
calls sent from the page. Never bodies, never secret values: every text that enters it goes through the Desk secrets'
masks."""

import itertools
from collections import deque

from tim_desk.messages import is_message, mask_value, msg

LIMIT = 10_000

DESK = "desk"
AGENT_LANE = "agent lane"
USER_LANE = "user lane"
CALLS = "call"


class Activity:
    def __init__(self, clock, events, mask):
        self._clock = clock
        self._events = events
        self._mask = mask
        self._rows = deque(maxlen=LIMIT)
        self._ids = itertools.count(1)

    def add(self, kind, message, **details):
        coded = message if is_message(message) else msg("raw", text=str(message))
        masked_message = mask_value(coded, self._mask)
        masked_details = {k: mask_value(v, self._mask) for k, v in details.items()}
        row = {"id": next(self._ids), "at": self._clock.now(), "kind": kind, "message": masked_message, **masked_details}
        self._rows.append(row)
        self._events.publish("activity", row)
        return row

    def rows(self):
        return list(self._rows)
