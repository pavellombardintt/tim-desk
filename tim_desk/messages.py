"""Coded user-facing messages (ADR 0001). Every text the backend sends to the page or the Windows notifier leaves it as
`{"code": str, "params": dict}`, never as a written sentence. The single Italian/English catalogue lives in
`static/messages.json`; the page (and the Windows notifier) turn codes into text in the chosen language.

`english()` is only for plain-English backend surfaces (pino logs, exception text and agent-lane answers)."""

import functools
import json
import re
from importlib import resources

_PLACEHOLDER = re.compile(r"\{([a-zA-Z0-9_]+)\}")


def msg(code, /, **params):
    return {"code": code, "params": params}


def is_message(value):
    return isinstance(value, dict) and isinstance(value.get("code"), str) and isinstance(value.get("params"), dict)


def mask_value(value, mask):
    """Applies `mask` to every string inside a coded message, dict or list, leaving message codes untouched."""
    if isinstance(value, str):
        return mask(value)
    if isinstance(value, list):
        return [mask_value(v, mask) for v in value]
    if isinstance(value, dict):
        if is_message(value):
            return {"code": value["code"], "params": {k: mask_value(v, mask) for k, v in value["params"].items()}}
        return {k: mask_value(v, mask) for k, v in value.items()}
    return value


@functools.lru_cache(maxsize=1)
def catalog():
    return json.loads(resources.files("tim_desk").joinpath("static/messages.json").read_text(encoding="utf-8"))


def catalog_json():
    return resources.files("tim_desk").joinpath("static/messages.json").read_text(encoding="utf-8")


def _format_special(code, params, texts):
    if code == "fmt_seconds":
        return texts["fmt_seconds"].replace("{value}", f"{float(params['seconds']):.1f}")
    if code == "fmt_duration":
        s = max(0, round(float(params["seconds"])))
        if s >= 60:
            return texts["fmt_duration_minutes"].replace("{minutes}", str(s // 60)).replace("{seconds}", str(s % 60))
        return texts["fmt_duration_seconds"].replace("{seconds}", str(s))
    if code == "fmt_ago":
        m = max(0, int(params["seconds"])) // 60
        if m >= 60:
            return texts["fmt_ago_hours"].replace("{hours}", str(m // 60)).replace("{minutes}", str(m % 60))
        return texts["fmt_ago_minutes"].replace("{minutes}", str(m))
    if code == "fmt_bytes":
        n = float(params["bytes"])
        if n < 1000:
            return texts["fmt_bytes"].replace("{value}", str(int(n))).replace("{unit}", "B")
        for unit in ("kB", "MB", "GB"):
            n /= 1000
            if n < 1000 or unit == "GB":
                return texts["fmt_bytes"].replace("{value}", f"{n:.1f}").replace("{unit}", unit)
    return None


def _render_value(value, texts):
    if is_message(value):
        return _render(value, texts)
    if isinstance(value, list):
        return ", ".join(_render_value(v, texts) for v in value)
    if value is None:
        return ""
    return str(value)


def _render(message, texts):
    code, params = message["code"], message["params"]
    special = _format_special(code, params, texts)
    if special is not None:
        return special
    template = texts.get(code, code)
    return _PLACEHOLDER.sub(lambda m: _render_value(params.get(m[1], ""), texts), template)


def english(message):
    """Plain-English rendering of a coded message, for pino logs, exception strings and agent-lane answers."""
    if not is_message(message):
        return str(message)
    return _render(message, catalog()["en"])


class CodedError(Exception):
    """An error carrying a coded user-facing `message` while `str(e)` stays plain English."""

    def __init__(self, code_or_message, /, **params):
        if is_message(code_or_message):
            message = code_or_message
        elif isinstance(code_or_message, str) and (params or code_or_message in catalog()["en"]):
            message = msg(code_or_message, **params)
        else:
            message = msg("raw", text=str(code_or_message))
        self.message = message
        super().__init__(english(message))
