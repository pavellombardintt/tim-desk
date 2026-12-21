"""The levels' log: the lines of the programs behind the levels (strongSwan's swanctl, openconnect, gcloud), as the
levels supervisor logs them on `tim_desk.levels`, kept for the Connection section. A logging handler on that logger: every
line goes through the Desk secrets' masks, and an open page gets each one as it comes."""

import itertools
import logging
from collections import deque

LOGGER = "tim_desk.levels"
LIMIT = 500


class LevelsLog(logging.Handler):
    def __init__(self, clock, events, mask):
        super().__init__(logging.INFO)
        self._clock = clock
        self._events = events
        self._mask = mask
        self._lines = deque(maxlen=LIMIT)
        self._ids = itertools.count(1)

    def emit(self, record):
        try:
            line = {
                "id": next(self._ids),
                "at": self._clock.now(),
                "level": "error" if record.levelno >= logging.ERROR else
                         "warn" if record.levelno >= logging.WARNING else "info",
                "text": self._mask(record.getMessage()),
            }  # fmt: skip
        except Exception:
            self.handleError(record)
            return
        self._lines.append(line)
        self._events.publish("levels-log", line)

    def lines(self):
        return list(self._lines)
