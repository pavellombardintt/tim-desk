"""The page key: one persistent value in the Desk's secrets file, in the `tim-desk-secrets` volume.

`python -m tim_desk.page_key` prints it: the wrapper and the "Apri TIM Desk" shortcut read it with `podman exec`,
so on the host it lives only in the memory of the Desk's own processes, never in a file.
"""

import hashlib
import hmac
import json
import os
import secrets
import sys
from pathlib import Path

SECRETS_FILE = "secrets.json"
# Where the `tim-desk-secrets` volume is mounted in the container.
SECRETS_DIR = os.environ.get("TIM_DESK_SECRETS_DIR", "/var/lib/tim-desk")


def _path(secrets_dir):
    return Path(secrets_dir) / SECRETS_FILE


def _load(secrets_dir):
    try:
        return json.loads(_path(secrets_dir).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def _save(secrets_dir, data):
    path = _path(secrets_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def read_page_key(secrets_dir):
    return _load(secrets_dir)["page_key"]


class PageKey:
    """Holds the page key and what it unlocks: the bearer check of the Desk's processes and the browser cookie."""

    def __init__(self, secrets_dir):
        self._dir = secrets_dir
        data = _load(secrets_dir)
        if "page_key" not in data:
            data["page_key"] = secrets.token_urlsafe(32)
            _save(secrets_dir, data)
        self._key = data["page_key"]

    def regenerate(self):
        # Read again first: the same file holds the Desk secrets too.
        data = _load(self._dir)
        data["page_key"] = secrets.token_urlsafe(32)
        _save(self._dir, data)
        self._key = data["page_key"]

    def matches(self, presented):
        return hmac.compare_digest(presented.encode(), self._key.encode())

    def cookie(self):
        # Derived from the key, not the key itself: it survives a Desk restart and dies with Rigenera.
        return hmac.new(self._key.encode(), b"tim-desk page cookie", hashlib.sha256).hexdigest()

    def cookie_matches(self, presented):
        return hmac.compare_digest(presented.encode(), self.cookie().encode())


if __name__ == "__main__":
    sys.stdout.write(read_page_key(SECRETS_DIR) + "\n")
