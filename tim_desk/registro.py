"""The Registro: one store, in time order, for the Desk's events and, later, agent lane requests, user lane
connections and calls. Never bodies, never secret values."""

import asyncio
import contextlib
import itertools
from collections import deque

LIMIT = 10_000

DESK = "desk"


class Registro:
    def __init__(self, clock):
        self._clock = clock
        self._rows = deque(maxlen=LIMIT)
        self._ids = itertools.count(1)
        self._listeners = set()

    def add(self, kind, text):
        row = {"id": next(self._ids), "at": self._clock.now(), "kind": kind, "text": text}
        self._rows.append(row)
        for queue in self._listeners:
            queue.put_nowait(row)
        return row

    def rows(self):
        return list(self._rows)

    @contextlib.contextmanager
    def listen(self):
        """New rows, from now on, as they are added."""
        queue = asyncio.Queue()
        self._listeners.add(queue)
        try:
            yield queue
        finally:
            self._listeners.discard(queue)
