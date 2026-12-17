"""What an open page is told as it happens: new Registro rows and each change of the Collegamento."""

import asyncio
import contextlib


class Events:
    def __init__(self):
        self._listeners = set()

    def publish(self, event, data):
        for queue in self._listeners:
            queue.put_nowait((event, data))

    @contextlib.contextmanager
    def listen(self):
        """(event, data) pairs, from now on, as they are published."""
        queue = asyncio.Queue()
        self._listeners.add(queue)
        try:
            yield queue
        finally:
            self._listeners.discard(queue)
