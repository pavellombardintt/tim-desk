"""The call history (Cronologia): every call sent from the page, with what left and what came back, kept 30 days in
the `tim-desk-secrets` volume (it holds tokens and secrets as they left), one `0600` file per send."""

import json
import os
from pathlib import Path

KEPT = 30 * 24 * 3600
HISTORY_DIR = "cronologia"
# What the list shows of each send: everything else is read from its file when it is opened.
SUMMARY = (
    "id", "at", "collection", "item", "postman_environment", "destination", "transaction", "duration", "error",
    "_hidden",
)


def summary(entry):
    out = {k: entry.get(k) for k in SUMMARY}
    sent, response = entry.get("sent") or {}, entry.get("response") or {}
    out.update(method=sent.get("method"), url=sent.get("url"), status=response.get("status"))
    return out


class CallHistory:
    def __init__(self, secrets_dir, clock):
        self._dir = Path(secrets_dir) / HISTORY_DIR
        self._clock = clock
        self._summaries = {}
        if self._dir.is_dir():
            for path in self._dir.glob("*.json"):
                try:
                    self._summaries[int(path.stem)] = summary(json.loads(path.read_text(encoding="utf-8")))
                except (OSError, ValueError):
                    continue
        self._next = max(self._summaries, default=0) + 1

    def add(self, entry):
        self._forget_old()
        entry = {**entry, "id": self._next}
        self._next += 1
        self._dir.mkdir(parents=True, exist_ok=True)
        path = self._dir / f"{entry['id']}.json"
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(entry, f, ensure_ascii=False)
        self._summaries[entry["id"]] = summary(entry)
        return entry

    def list(self):
        """The summaries, the last send first."""
        self._forget_old()
        return [self._summaries[i] for i in sorted(self._summaries, reverse=True)]

    def get(self, entry_id):
        self._forget_old()
        if entry_id not in self._summaries:
            raise KeyError(entry_id)
        return json.loads((self._dir / f"{entry_id}.json").read_text(encoding="utf-8"))

    def _forget_old(self):
        oldest = self._clock.now() - KEPT
        for i, s in list(self._summaries.items()):
            if s["at"] < oldest:
                del self._summaries[i]
                (self._dir / f"{i}.json").unlink(missing_ok=True)
