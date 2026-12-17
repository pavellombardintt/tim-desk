"""What an open page is told as it happens: new Registro rows and each change of the Collegamento."""

import asyncio
import contextlib


class Events:
    def __init__(self):
        self._listeners = set()
        self.closed = False

    def publish(self, event, data):
        for queue in self._listeners:
            queue.put_nowait((event, data))

    def close(self):
        """The Desk is stopping: every listener gets None, and ends."""
        self.closed = True
        for queue in self._listeners:
            queue.put_nowait(None)

    @contextlib.contextmanager
    def listen(self):
        """(event, data) pairs, from now on, as they are published; None once the Desk is stopping."""
        queue = asyncio.Queue()
        if self.closed:
            queue.put_nowait(None)
        self._listeners.add(queue)
        try:
            yield queue
        finally:
            self._listeners.discard(queue)
