"""The Desk's secrets file: one `0600` JSON file in the `tim-desk-secrets` volume, holding the page key and the Desk
secrets. No application-level encryption, no backup."""

import json
import os
from pathlib import Path

SECRETS_FILE = "secrets.json"
# Where the `tim-desk-secrets` volume is mounted in the container.
SECRETS_DIR = os.environ.get("TIM_DESK_SECRETS_DIR", "/var/lib/tim-desk")


def _path(secrets_dir):
    return Path(secrets_dir) / SECRETS_FILE


def load(secrets_dir):
    try:
        return json.loads(_path(secrets_dir).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def save(secrets_dir, data):
    path = _path(secrets_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(tmp, path)
