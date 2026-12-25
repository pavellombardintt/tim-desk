"""Tests for the new page shell on `/next`: page-key protection, asset serving, and Playwright e2e against Desk fakes."""

import asyncio
import contextlib
import json
import socket
from pathlib import Path

import httpx
import pytest
import uvicorn
from playwright.async_api import async_playwright, expect

from conftest import FakeClock, FakeLevels, FakeNetwork, FakeRuntime, FakeUpstreams
from tim_desk.desk import create_desk
from tim_desk.page_key import read_page_key

ROOT = Path(__file__).resolve().parent.parent
WEB_DIST = ROOT / "web" / "dist"


async def test_next_requires_page_key_and_serves_built_assets(desk):
    assert (WEB_DIST / "index.html").is_file(), "Run `npm run build` in web/ before running /next tests"

    async with desk.new_browser() as stranger:
        locked = await stranger.get("/next", headers={"Accept-Language": "en-US,en;q=0.9"})
    assert locked.status_code == 401
    assert "This browser does not hold the page key" in locked.text

    async with desk.unlocked_browser() as browser:
        page = await browser.get("/next")
        slash = await browser.get("/next/")
        traversal = await browser.get("/next/../pyproject.toml")
        missing = await browser.get("/next/assets/does-not-exist.js")

        assert page.status_code == 200
        assert slash.status_code == 200
        assert page.headers["cache-control"] == "no-store"
        assert "/next/assets/" in page.text
        assert traversal.status_code == 404
        assert missing.status_code == 404

        assets = list((WEB_DIST / "assets").glob("*.js"))
        assert assets
        asset = await browser.get(f"/next/assets/{assets[0].name}")
        assert asset.status_code == 200
        assert "immutable" in asset.headers["cache-control"]


async def test_next_returns_503_when_build_directory_is_missing(desk, tmp_path, monkeypatch):
    monkeypatch.setenv("TIM_DESK_NEXT_DIR", str(tmp_path / "missing"))
    async with desk.unlocked_browser() as browser:
        r = await browser.get("/next")
    assert r.status_code == 503


@contextlib.asynccontextmanager
async def _live_desk(tmp_path, *, fresh=False):
    """Starts the real Desk page app on an ephemeral loopback port wired to the existing Python fakes."""
    levels, upstreams, network, clock, runtime = (
        FakeLevels(),
        FakeUpstreams(),
        FakeNetwork(),
        FakeClock(),
        FakeRuntime(),
    )
    upstreams.add("ordini.prod.example.test", lambda r: httpx.Response(200, json={"ok": True}))
    upstreams.add("kibana-evo.example.test", lambda r: httpx.Response(200, json={"status": {"overall": {"level": "available"}}}))
    config_dir = tmp_path / "config"
    config_dir.mkdir()
    if not fresh:
        config_doc = {
            "shared": {
                "level1": {
                    "gateway": "vpn1.example.test",
                    "group": "TIM",
                    "user_domain": "tim.it",
                    "domains": [".example.test"],
                    "networks": [],
                },
                "level2": {
                    "server": "vpn2.example.test",
                    "pins": ["pin-sha256:test"],
                    "domains": [],
                    "networks": [],
                },
                "environments": {
                    "collaudo": {"hosts": ["api.collaudo.example.test"], "kibana": ""},
                    "produzione": {"hosts": ["ordini.prod.example.test"], "kibana": ""},
                },
            },
            "personal": {"matricola": "u123456", "language": "it", "guided_setup_completed": 1_800_000_000},
        }
        (config_dir / "config.json").write_text(json.dumps(config_doc), encoding="utf-8")
    else:
        levels.server_pin = "pin-sha256:fresh-e2e="

    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    sock.listen(16)
    port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"

    d = create_desk(
        levels=levels,
        upstreams=upstreams,
        proxied=upstreams.via,
        network=network,
        clock=clock,
        secrets_dir=tmp_path,
        config_dir=config_dir,
        runtime=runtime,
        user_lane_proxy="http://127.0.0.1:1",
        page_origin=origin,
        host_folder=Path,
    )

    server = uvicorn.Server(uvicorn.Config(d.page, log_level="warning", timeout_graceful_shutdown=1))
    task = asyncio.create_task(server.serve(sockets=[sock]))
    try:
        while not server.started:
            await asyncio.sleep(0.02)
        yield d, origin, tmp_path
    finally:
        d.closing()
        server.should_exit = True
        server.force_exit = True
        await asyncio.wait_for(task, timeout=10)
        sock.close()


async def test_next_shell_e2e_live_status_lights_confirmations_language_and_themes(tmp_path):
    assert (WEB_DIST / "index.html").is_file(), "Run `npm run build` in web/ before running e2e tests"

    async with _live_desk(tmp_path) as (d, origin, secrets_dir):
        key = read_page_key(secrets_dir)
        async with httpx.AsyncClient(base_url=origin, trust_env=False) as client:
            # Unlock an API client to seed the two VPN network secrets.
            link = (await client.get("/login/link", headers={"Authorization": f"Bearer {key}"})).json()["url"]
            await client.get(link.removeprefix(origin))
            headers = {"Origin": origin}
            assert (await client.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-test"}, headers=headers)).status_code == 200
            assert (
                await client.put("/api/secrets/PASSWORD_2_LIVELLO", json={"value": "pw-test"}, headers=headers)
            ).status_code == 200

            browser_link = (await client.get("/login/link", headers={"Authorization": f"Bearer {key}"})).json()["url"]

        async with async_playwright() as pw:
            browser = await pw.chromium.launch()
            context = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="light")
            page = await context.new_page()

            # 1. /next is behind the page key before unlocking.
            resp = await page.goto(f"{origin}/next")
            assert resp is not None and resp.status == 401

            # 2. Unlock via one-time link, then load /next.
            await page.goto(browser_link)
            await page.goto(f"{origin}/next")
            await expect(page.get_by_test_id("shell")).to_be_visible()
            await expect(page.locator("html")).to_have_attribute("data-theme", "light")
            await expect(page.locator("html")).to_have_attribute("lang", "it")
            await expect(page.get_by_role("heading", name="Stato")).to_be_visible()
            await expect(page.locator('[data-light="container"]')).to_have_attribute("data-s", "up")
            await expect(page.locator('[data-light="proxy"]')).to_have_attribute("data-s", "up")
            await expect(page.locator('[data-light="level1"]')).to_have_attribute("data-s", "down")
            await expect(page.get_by_role("link", name="Apri nella pagina attuale")).to_have_attribute(
                "href", "/#/collegamento"
            )

            # 3. Status lights follow the levels live over SSE.
            await d.connection.connect()
            await expect(page.locator('[data-light="level1"]')).to_have_attribute("data-s", "otp")
            await expect(page.locator('[data-light="level1"]')).to_contain_text("aspetta l'OTP")

            await d.connection.submit({"otp": "123456"})
            await expect(page.locator('[data-light="level1"]')).to_have_attribute("data-s", "up")
            await expect(page.locator('[data-light="level2"]')).to_have_attribute("data-s", "otp")

            await d.connection.submit({"otp": "654321"})
            await expect(page.locator('[data-light="level2"]')).to_have_attribute("data-s", "up")
            await expect(page.locator('[data-light="gcloud"]')).to_have_attribute("data-s", "code")

            await d.connection.submit({"code": "gcloud-code"})
            await expect(page.locator('[data-light="gcloud"]')).to_have_attribute("data-s", "up")

            # 4. Transaction under review appears under the Transaction nav entry live.
            async with httpx.AsyncClient(base_url=origin, trust_env=False) as api_client:
                tx_link = (await api_client.get("/login/link", headers={"Authorization": f"Bearer {key}"})).json()["url"]
                await api_client.get(tx_link.removeprefix(origin))
                r = await api_client.put(
                    "/api/transaction",
                    json={"id": "B7E40125993C41D08F2A6E1C", "environment": "collaudo"},
                    headers={"Origin": origin},
                )
                assert r.status_code == 200
            await expect(page.get_by_test_id("sidebar-tx")).to_contain_text("collaudo")

            # 5. Live confirmation notice + side panel + answering Yes unblocks the agent-lane request.
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=d.agent_lane),
                base_url="http://127.0.0.1:8480",
            ) as agent_client:
                agent_req = asyncio.create_task(
                    agent_client.post(
                        "/https://ordini.prod.example.test/v1/orders",
                        json={"item": "demo"},
                        headers={"User-Agent": "copilot-test"},
                    )
                )
                await expect(page.get_by_test_id("confirmations-notice")).to_be_visible()
                await expect(page.get_by_test_id("confirmations-badge")).to_have_text("1")

                await page.get_by_test_id("confirmations-notice").get_by_role("button", name="Apri").click()
                panel = page.get_by_test_id("confirmations-panel")
                await expect(panel).to_be_visible()
                await panel.get_by_role("button", name="Sì").click()

                agent_resp = await asyncio.wait_for(agent_req, timeout=5)
                assert agent_resp.status_code == 200
                await expect(page.get_by_test_id("confirmations-notice")).to_have_count(0)
                await panel.get_by_role("button", name="Chiudi").click()

            # 6. Language switches via the globe menu and persists across reload.
            await page.get_by_test_id("language-trigger").click()
            await page.get_by_role("menuitemradio", name="English").click()
            await expect(page.locator("html")).to_have_attribute("lang", "en")
            await expect(page.get_by_role("heading", name="Status")).to_be_visible()
            await expect(page.get_by_role("link", name="Connection")).to_be_visible()

            await page.reload()
            await expect(page.locator("html")).to_have_attribute("lang", "en")
            await expect(page.get_by_role("heading", name="Status")).to_be_visible()

            # 7. Theme follows system color scheme and narrow 960 px width collapses sidebar to icons.
            await page.emulate_media(color_scheme="dark")
            await expect(page.locator("html")).to_have_attribute("data-theme", "dark")

            await page.set_viewport_size({"width": 960, "height": 800})
            await expect(page.get_by_role("navigation", name="Sections")).to_have_attribute("data-collapsed", "true")

            await context.close()
            await browser.close()


async def test_next_configuration_section_e2e(tmp_path):
    assert (WEB_DIST / "index.html").is_file(), "Run `npm run build` in web/ before running e2e tests"

    async with _live_desk(tmp_path) as (_d, origin, secrets_dir):
        key = read_page_key(secrets_dir)
        helper_jobs = []

        async def run_fake_helper():
            catalog = [
                {
                    "name": "git",
                    "label": "Proxy git per GitLab TIM",
                    "description": "Configura git",
                    "installed": True,
                    "can_add": True,
                },
                {
                    "name": "browser-edge",
                    "label": "Profilo TIM Desk di Edge",
                    "description": "Profilo Edge",
                    "installed": True,
                    "can_add": True,
                },
            ]
            async with httpx.AsyncClient(base_url=origin, trust_env=False, timeout=30) as host:
                headers = {"Authorization": f"Bearer {key}"}
                while True:
                    r = await host.get("/host/work", headers=headers)
                    if r.status_code == 204:
                        continue
                    job = r.json()
                    helper_jobs.append(job)
                    if job["action"] == "pick-folder":
                        payload = {"ok": True, "path": "C:\\Users\\e2e\\Postman\\picked", "output": ""}
                    elif job["action"] == "pick-file":
                        payload = {"ok": True, "path": "C:\\Program Files\\Chrome\\chrome.exe", "output": ""}
                    else:
                        payload = {"ok": True, "output": f"[OK] {job['action']}", "clients": catalog}
                    await host.post(f"/host/work/{job['id']}", json=payload, headers=headers)

        helper_task = asyncio.create_task(run_fake_helper())
        try:
            async with httpx.AsyncClient(base_url=origin, trust_env=False) as client:
                link = (await client.get("/login/link", headers={"Authorization": f"Bearer {key}"})).json()["url"]
                await client.get(link.removeprefix(origin))
                headers = {"Origin": origin}
                assert (
                    await client.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-e2e-val"}, headers=headers)
                ).status_code == 200
                assert (
                    await client.put(
                        "/api/secrets/KIBANA_API_KEY",
                        json={"environment": "collaudo", "value": "evo-kibana-e2e"},
                        headers=headers,
                    )
                ).status_code == 200
                browser_link = (
                    await client.get("/login/link", headers={"Authorization": f"Bearer {key}"})
                ).json()["url"]

            async with async_playwright() as pw:
                browser = await pw.chromium.launch()
                context = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="light")
                page = await context.new_page()

                await page.goto(browser_link)
                await page.goto(f"{origin}/next#/configuration")
                await expect(page.get_by_test_id("section-configuration")).to_be_visible()
                await expect(page.get_by_role("heading", name="Configurazione", level=1)).to_be_visible()

                # 1. Reveal a secret through /api/secrets/{name}/reveal, then hide it again.
                await page.get_by_role("button", name="Mostra valore di KIBANA_API_KEY (collaudo)").click()
                await expect(page.get_by_text("evo-kibana-e2e")).to_be_visible()
                await page.get_by_role("button", name="Nascondi valore di KIBANA_API_KEY (collaudo)").click()
                await expect(page.get_by_text("evo-kibana-e2e")).to_have_count(0)

                # 2. Switch to Personal -> live dark theme preview + native Sfoglia folder picker -> Save -> restart banner + reload persistence.
                await page.get_by_role("button", name="Configurazione personale").click()
                await page.get_by_role("radiogroup", name="Tema della pagina").get_by_role("radio", name="Scuro").click()
                await expect(page.locator("html")).to_have_attribute("data-theme", "dark")

                await page.get_by_role("button", name="Sfoglia…").first.click()
                await expect(page.get_by_text("C:\\Users\\e2e\\Postman\\picked")).to_be_visible()

                await page.get_by_role("button", name="Salva configurazione").click()
                await expect(page.get_by_test_id("restart-banner")).to_be_visible()
                await expect(page.get_by_test_id("restart-banner")).to_contain_text("Cartelle Postman")

                await page.reload()
                await expect(page.locator("html")).to_have_attribute("data-theme", "dark")

                # 3. Symmetrical Export modal opens with both cards and bordered Cancel button.
                await page.get_by_role("button", name="Esporta").click()
                exp_dlg = page.get_by_role("dialog", name="Esporta configurazione condivisa")
                await expect(exp_dlg).to_be_visible()
                await expect(exp_dlg.get_by_text("Cosa contiene il file:")).to_be_visible()
                await expect(exp_dlg.get_by_text("Cosa resta escluso:")).to_be_visible()
                await exp_dlg.get_by_role("button", name="Annulla").click()

                # 4. Switch language to English via top-bar globe menu and toggle theme from top-bar theme menu.
                await page.get_by_test_id("language-trigger").click()
                await page.get_by_role("menuitemradio", name="English").click()
                await expect(page.locator("html")).to_have_attribute("lang", "en")
                await expect(page.get_by_role("heading", name="Configuration", level=1)).to_be_visible()
                await expect(page.get_by_role("heading", name="Desk secrets", level=2)).to_be_visible()

                await page.get_by_test_id("theme-trigger").click()
                await page.get_by_role("menuitemradio", name="Light").click()
                await expect(page.locator("html")).to_have_attribute("data-theme", "light")
                await page.reload()
                await expect(page.locator("html")).to_have_attribute("data-theme", "light")

                # 5. Page key regenerate with danger ConfirmDialog keeps this browser connected.
                await page.get_by_role("button", name="Page key").click()
                await page.get_by_role("button", name="Regenerate page key").click()
                pk_dlg = page.get_by_role("dialog", name="Regenerate the page key?")
                await expect(pk_dlg).to_be_visible()
                await pk_dlg.get_by_role("button", name="Regenerate").click()
                await expect(page.get_by_text("other browsers lost access")).to_be_visible()

                await context.close()
                await browser.close()

            assert any(j["action"] == "pick-folder" for j in helper_jobs)
        finally:
            helper_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await helper_task


async def test_next_guided_setup_e2e(tmp_path):
    assert (WEB_DIST / "index.html").is_file(), "Run `npm run build` in web/ before running e2e tests"

    async with _live_desk(tmp_path, fresh=True) as (_d, origin, secrets_dir):
        key = read_page_key(secrets_dir)
        async with httpx.AsyncClient(base_url=origin, trust_env=False) as client:
            browser_link = (await client.get("/login/link", headers={"Authorization": f"Bearer {key}"})).json()["url"]

        async with async_playwright() as pw:
            browser = await pw.chromium.launch()
            context = await browser.new_context(
                viewport={"width": 1440, "height": 900},
                color_scheme="light",
                locale="it-IT",
            )
            page = await context.new_page()

            await page.goto(browser_link)
            await page.goto(f"{origin}/next")

            # 1. Fresh Desk opens Guided setup automatically as a dedicated full-page surface.
            surface = page.get_by_test_id("guided-setup")
            await expect(surface).to_be_visible()
            await expect(page).to_have_url(f"{origin}/next#/guided-setup")
            await expect(page.get_by_role("navigation", name="Sezioni")).to_have_count(0)
            await expect(surface.get_by_role("heading", name="Benvenuto in TIM Desk", level=1)).to_be_visible()
            await expect(surface.get_by_label("Stato della rete")).to_have_count(0)
            await expect(surface.get_by_test_id("phase-substeps")).to_be_visible()
            # Phase labels (including "Strumenti facoltativi") fit without horizontal truncation.
            opt_phase = surface.locator('[data-phase="facoltativi"]')
            overflow = await opt_phase.evaluate("el => el.scrollWidth > el.clientWidth")
            assert not overflow

            # 2. Shared configuration: 2-part manual entry.
            await surface.get_by_role("button", name="Inizia").click()
            await surface.get_by_role("button", name="Compila a mano").click()
            await surface.locator("#gs-l1-gateway").fill("vpn1.example.test")
            await surface.locator("#gs-l1-group").fill("TIM")
            await surface.get_by_role("button", name="Avanti (2° livello)").click()

            await surface.locator("#gs-l2-server").fill("vpn2.example.test")
            await surface.get_by_role("button", name="Salva e continua").click()

            # 3. Matricola with X012345 placeholder.
            await expect(surface.get_by_role("heading", name="Matricola", level=1)).to_be_visible()
            await expect(surface.locator("#gs-matricola")).to_have_attribute("placeholder", "X012345")
            await surface.locator("#gs-matricola").fill("X012345")
            await surface.get_by_role("button", name="Continua").click()

            # 4. 1st level PSK.
            await expect(surface.get_by_role("heading", name="PSK del 1° livello", level=1)).to_be_visible()
            await surface.locator("#gs-psk").fill("psk-fresh-e2e")
            await surface.get_by_role("button", name="Continua").click()

            # 5. 1st level free check + OTP login (maxlength=6) + contextual Stato strip.
            await expect(surface.get_by_role("heading", name="1° livello", level=1)).to_be_visible()
            await expect(surface.get_by_label("Stato della rete")).to_be_visible()
            await surface.get_by_role("button", name="Verifica gateway").click()
            await expect(surface.locator("#gs-otp-l1")).to_have_attribute("maxlength", "6")
            await surface.locator("#gs-otp-l1").fill("123456")
            await surface.get_by_role("button", name="Collega").click()
            await expect(surface.get_by_text("1° livello attivo e verificato")).to_be_visible()
            await surface.get_by_role("button", name="Continua").click()

            # 6. 2nd level free check + certificate PIN confirmation + password & OTP login.
            await expect(surface.get_by_role("heading", name="2° livello", level=1)).to_be_visible()
            await surface.get_by_role("button", name="Verifica server").click()
            await expect(surface.get_by_text("pin-sha256:fresh-e2e=")).to_be_visible()
            await surface.get_by_role("button", name="Conferma il certificato").click()
            await expect(surface.locator("#gs-otp-l2")).to_have_attribute("maxlength", "6")
            await surface.locator("#gs-l2-password").fill("pw2-fresh-e2e")
            await surface.locator("#gs-otp-l2").fill("654321")
            await surface.get_by_role("button", name="Collega").click()
            await expect(surface.get_by_text("2° livello attivo e verificato")).to_be_visible()
            await surface.get_by_role("button", name="Continua").click()

            # 7. Optional steps: skip gcloud, verify Kibana collaudo via FakeUpstreams, skip rest.
            await expect(surface.get_by_role("heading", name="gcloud", level=1)).to_be_visible()
            await expect(surface.get_by_text("Passi obbligatori completati:")).to_be_visible()
            await surface.get_by_role("button", name="Salta", exact=True).click()

            await expect(surface.get_by_role("heading", name="Kibana collaudo", level=1)).to_be_visible()
            await surface.locator("#gs-kibana-host-collaudo").fill("https://kibana-evo.example.test")
            await surface.locator("#gs-kibana-secret-collaudo").fill("evo-key-e2e")
            await surface.get_by_role("button", name="Prova connessione e continua").click()

            await expect(surface.get_by_role("heading", name="Kibana produzione", level=1)).to_be_visible()
            await surface.get_by_role("button", name="Salta", exact=True).click()
            await expect(surface.get_by_role("heading", name="Client", level=1)).to_be_visible()
            await surface.get_by_role("button", name="Salta", exact=True).click()

            # 8. Summary in dark theme + English switch -> POST /api/setup/complete -> /next#/connection with both levels up.
            await expect(surface.get_by_role("heading", name="Riepilogo", level=1)).to_be_visible()
            await expect(surface.locator('[data-phase="chiusura"]')).to_have_attribute("data-state", "done")
            await page.emulate_media(color_scheme="dark")
            await expect(page.locator("html")).to_have_attribute("data-theme", "dark")

            await surface.get_by_test_id("language-trigger").click()
            await page.get_by_role("menuitemradio", name="English").click()
            await expect(surface.get_by_role("heading", name="Summary", level=1)).to_be_visible()

            await surface.get_by_role("button", name="Go to Connection").click()
            await expect(page).to_have_url(f"{origin}/next#/connection")
            await expect(page.get_by_test_id("shell")).to_be_visible()
            await expect(page.locator('[data-light="level1"]')).to_have_attribute("data-s", "up")
            await expect(page.locator('[data-light="level2"]')).to_have_attribute("data-s", "up")

            # 9. Reloading /next now stays on the main shell; Configuration can reopen Guided setup and Exit returns there.
            await page.goto(f"{origin}/next")
            await expect(page.get_by_test_id("shell")).to_be_visible()
            await page.get_by_role("link", name="Configuration").click()
            await expect(page.get_by_test_id("section-configuration")).to_be_visible()
            await page.get_by_role("button", name="Guided setup").click()
            await page.get_by_role("button", name="Run guided setup again").click()
            reopened = page.get_by_test_id("guided-setup")
            await expect(reopened).to_be_visible()
            await reopened.get_by_test_id("theme-trigger").click()
            await page.get_by_role("menuitemradio", name="Light").click()
            await expect(page.locator("html")).to_have_attribute("data-theme", "light")
            await reopened.get_by_role("button", name="Exit").click()
            await expect(page).to_have_url(f"{origin}/next#/configuration")
            await expect(page.get_by_test_id("section-configuration")).to_be_visible()

            await context.close()
            await browser.close()
