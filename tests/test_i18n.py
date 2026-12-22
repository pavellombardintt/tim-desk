import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

from tim_desk.configuration import FIELDS_BY_PATH
from tim_desk.messages import catalog, english, msg

ORIGIN = "http://127.0.0.1:8479"
POST = {"Origin": ORIGIN}
ROOT = Path(__file__).resolve().parent.parent
PLACEHOLDER = re.compile(r"\{([a-zA-Z0-9_]+)\}")


async def test_personal_language_defaults_empty_accepts_it_and_en_and_rejects_others(desk):
    async with desk.unlocked_browser() as browser:
        initial = (await browser.get("/api/config")).json()
        to_en = await browser.put("/api/config", json={"personal": {"language": "EN"}}, headers=POST)
        after_en = (await browser.get("/api/config")).json()
        to_it = await browser.put("/api/config", json={"personal": {"language": "it"}}, headers=POST)
        after_it = (await browser.get("/api/config")).json()
        bad = await browser.put("/api/config", json={"personal": {"language": "fr"}}, headers=POST)

    assert initial["personal"]["language"] == ""
    assert to_en.status_code == 200
    assert after_en["personal"]["language"] == "en"
    assert to_it.status_code == 200
    assert after_it["personal"]["language"] == "it"
    assert bad.status_code == 400
    assert bad.json()["error"] == msg(
        "config_invalid_language", field=FIELDS_BY_PATH["personal.language"].message, value="fr"
    )


async def test_coded_activity_rows_carry_codes_with_masked_params_and_both_languages(desk):
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "super-secret-psk"}, headers=POST)
        await browser.put("/api/config", json={"personal": {"language": "en"}}, headers=POST)
        rows = (await browser.get("/api/activity")).json()["rows"]

    assert all("message" in r and "text" not in r for r in rows)
    assert rows[0]["message"] == msg("desk_started")
    assert rows[-1]["message"] == msg("config_changed", fields=[FIELDS_BY_PATH["personal.language"].message])
    assert english(rows[0]["message"]) == "Desk started"
    assert english(rows[-1]["message"]) == "Configuration changed: Personal · Language"
    assert catalog()["it"]["desk_started"] == "Desk avviato"
    assert "super-secret-psk" not in json.dumps(rows)


def test_every_catalogue_entry_has_both_languages_and_matching_placeholders():
    cat = catalog()
    assert set(cat) == {"it", "en"}
    assert set(cat["it"]) == set(cat["en"])
    for code, it_text in cat["it"].items():
        en_text = cat["en"][code]
        assert it_text.strip(), f"empty Italian text for {code}"
        assert en_text.strip(), f"empty English text for {code}"
        assert set(PLACEHOLDER.findall(it_text)) == set(PLACEHOLDER.findall(en_text)), f"placeholder mismatch: {code}"


def test_every_static_message_code_in_the_backend_exists_in_the_catalogue():
    cat = catalog()["en"]
    special = {"fmt_seconds", "fmt_duration", "fmt_ago", "fmt_bytes"}
    code_call = re.compile(r"""\b(?:msg|CodedError|ConfigError|SecretError|StepError|Busy|FileError|HostError|HostInputError|TransactionError|LevelFailed)\(\s*["']([a-z][a-z0-9_.]+)["']""")
    missing = []
    for path in (ROOT / "tim_desk").glob("*.py"):
        if path.name == "messages.py":
            continue
        text = path.read_text(encoding="utf-8")
        for match in code_call.finditer(text):
            code = match.group(1)
            if code not in cat and code not in special:
                missing.append(f"{path.name}: {code}")
    assert missing == []


async def test_the_old_page_still_serves_italian_and_locked_page_follows_accept_language(desk):
    async with desk.unlocked_browser() as browser:
        page = await browser.get("/")
    async with desk.new_browser() as stranger:
        locked_it = await stranger.get("/", headers={"Accept-Language": "it-IT,it;q=0.9"})
        locked_en = await stranger.get("/", headers={"Accept-Language": "en-US,en;q=0.9"})

    assert page.status_code == 200
    assert "__TIM_DESK_MESSAGES__" not in page.text
    assert '"desk_started": "Desk avviato"' in page.text
    assert "Collegamento" in page.text and "Configurazione" in page.text
    assert locked_it.status_code == 401 and "Questo browser non ha la chiave della pagina" in locked_it.text
    assert locked_en.status_code == 401 and "This browser does not hold the page key" in locked_en.text


@pytest.mark.skipif(sys.platform != "win32", reason="Windows PowerShell notifier")
def test_windows_notifier_formats_toast_in_the_personal_configuration_language(tmp_path):
    notifier = (ROOT / "scripts" / "notifier.ps1").read_text(encoding="utf-8")
    # Extract only the pure language + message formatting helpers so no real Windows toast is raised.
    start = notifier.index("function ToastLanguage")
    end = notifier.index("function Show(")
    helpers = notifier[start:end]
    catalog_path = ROOT / "tim_desk" / "static" / "messages.json"
    sentence = json.dumps(msg("confirm_produzione_read", host="ordini.prod.example.test"))

    def render(lang):
        (tmp_path / "config.json").write_text(json.dumps({"personal": {"language": lang}}), encoding="utf-8")
        script = (
            f"$ConfigDir = '{tmp_path}'\n"
            f"$catalog = Get-Content -Raw -Encoding UTF8 '{catalog_path}' | ConvertFrom-Json\n"
            f"{helpers}\n"
            f"$lang = ToastLanguage\n"
            f"$title = Format-DeskMessage ([pscustomobject]@{{ code = 'toast_confirmation_title'; params = [pscustomobject]@{{}} }}) $lang\n"
            f"$s = '{sentence}' | ConvertFrom-Json\n"
            f"$body = Format-DeskMessage $s $lang\n"
            f"@{{ lang = $lang; title = $title; body = $body }} | ConvertTo-Json -Compress\n"
        )
        out = subprocess.check_output(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
             "[Console]::OutputEncoding = [Text.Encoding]::UTF8; " + script],
            encoding="utf-8",
        )
        return json.loads(out)

    assert render("it") == {
        "lang": "it",
        "title": "L'agente aspetta la tua conferma",
        "body": "L'agente vuole leggere da produzione: ordini.prod.example.test",
    }
    assert render("en") == {
        "lang": "en",
        "title": "The agent is waiting for your confirmation",
        "body": "The agent wants to read from produzione: ordini.prod.example.test",
    }
