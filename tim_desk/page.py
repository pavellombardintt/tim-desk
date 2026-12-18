"""The page listener (8479): the page and its APIs behind the page key."""

import asyncio
import json
import secrets
from importlib import resources

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, PlainTextResponse, Response, StreamingResponse
from starlette.routing import Route

from tim_desk.configuration import FIELDS, ConfigError
from tim_desk.confirmations import Closed
from tim_desk.connection import Busy, StepError
from tim_desk.desk_secrets import SecretError, per_environment
from tim_desk.host_clients import NO_HELPER, HostError
from tim_desk.registro import DESK

LOCKED = "Questo browser non ha la chiave della pagina: apri TIM Desk dal menu Start (TIM Desk > Apri TIM Desk) o con Apri nella tool-dashboard"
ALREADY_CLOSED = "Questa conferma è già chiusa"
NO_CONFIRMATION = "Il Desk non conosce questa conferma: è di prima di un riavvio, o non c'è mai stata"
COOKIE = "tim-desk-page"
COOKIE_MAX_AGE = 400 * 24 * 3600  # the longest a browser keeps a cookie: in practice, until Rigenera
LINK_TTL = 60
HEARTBEAT = 15
OPEN_PATHS = {"/healthz", "/login", "/login/link"}
# Asked by the Desk's own processes on the host with the page key as a Bearer token, never by a browser.
HOST_PATHS = "/host/"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

# A navigation from the page itself, not a redirect: a SameSite=Strict cookie is not sent on a redirect chain that
# started on another site (a link clicked elsewhere).
_ENTER = """<!doctype html><meta charset="utf-8"><title>TIM Desk</title>
<script>location.replace("/")</script>"""


def _locked(status):
    return PlainTextResponse(LOCKED, status_code=status)


def _sse(event, data):
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


class _OneTimeLinks:
    def __init__(self, clock):
        self._clock = clock
        self._codes = {}

    def new(self):
        self._forget_expired()
        code = secrets.token_urlsafe(32)
        self._codes[code] = self._clock.now() + LINK_TTL
        return code

    def use(self, code):
        self._forget_expired()
        return self._codes.pop(code, None) is not None

    def forget_all(self):
        self._codes.clear()

    def _forget_expired(self):
        now = self._clock.now()
        self._codes = {c: exp for c, exp in self._codes.items() if exp > now}


def create_page(
    *, page_key, registro, events, desk_secrets, configuration, connection, confirmations, guided_setup, host_clients,
    clock, origin,
):
    links = _OneTimeLinks(clock)
    page_html = resources.files("tim_desk").joinpath("static/index.html").read_text(encoding="utf-8")

    async def healthz(request):
        # Up as soon as the server is: the tool-dashboard reads "the Desk is running", whatever the levels.
        return PlainTextResponse("ok")

    async def new_one_time_link(request):
        # Asked by the Desk's own processes on the host (wrapper, shortcut), which hold the page key.
        if not _bearer_matches(request, page_key):
            return _locked(401)
        return JSONResponse({"url": f"{origin}/login?code={links.new()}"})

    async def open_one_time_link(request):
        if not links.use(request.query_params.get("code", "")):
            return _locked(401)
        registro.add(DESK, "Pagina aperta con un link monouso")
        response = HTMLResponse(_ENTER)
        _set_cookie(response, page_key)
        return response

    async def index(request):
        return HTMLResponse(page_html, headers={"Cache-Control": "no-store"})

    async def regenerate(request):
        page_key.regenerate()
        links.forget_all()
        registro.add(DESK, "Chiave della pagina rigenerata: gli altri browser hanno perso l'accesso")
        # The browser that pressed Rigenera stays in; every other one is out.
        response = JSONResponse({"ok": True})
        _set_cookie(response, page_key)
        return response

    async def registro_rows(request):
        return JSONResponse({"rows": registro.rows()})

    async def setup(request):
        # Until the guided setup is completed, and whenever mandatory data is missing, the page opens on it.
        return JSONResponse(guided_setup.status())

    def setup_action(action):
        async def endpoint(request):
            body = await _json(request)
            try:
                error = await action(request.path_params, body)
            except StepError as e:
                return JSONResponse({"error": str(e)}, status_code=400)
            except Busy as e:
                return JSONResponse({"error": str(e)}, status_code=409)
            # A failed check or a rejection is not a refused request: the step shows it and stays.
            return JSONResponse({**guided_setup.status(), "error": error})

        return endpoint

    async def setup_complete(params, body):
        guided_setup.complete()

    async def secrets_list(request):
        return JSONResponse({"secrets": desk_secrets.list()})

    async def config_read(request):
        fields = [
            {"path": ".".join(f.path), "group": f.group, "label": f.label, "kind": f.kind, "mandatory": f.mandatory}
            for f in FIELDS
        ]
        return JSONResponse({**configuration.read(), "fields": fields})

    async def config_change(request):
        body = await _json(request)
        try:
            changed = configuration.change({k: body[k] for k in ("shared", "personal") if k in body})
        except ConfigError as e:
            return JSONResponse({"error": str(e)}, status_code=400)
        if changed:
            registro.add(DESK, "Configurazione cambiata: " + ", ".join(changed))
        return JSONResponse({"ok": True, "changed": changed})

    async def config_export(request):
        return JSONResponse(
            configuration.shared(),
            headers={"Content-Disposition": 'attachment; filename="tim-desk-configurazione-condivisa.json"'},
        )

    async def config_import(request):
        body = await _json(request)
        if not isinstance(body.get("shared"), dict):
            return JSONResponse({"error": "Non è una configurazione condivisa esportata da TIM Desk"}, status_code=400)
        try:
            configuration.change({"shared": body["shared"]}, part="shared")
        except ConfigError as e:
            return JSONResponse({"error": str(e)}, status_code=400)
        registro.add(DESK, "Configurazione condivisa importata")
        return JSONResponse({"ok": True})

    async def secret_set(request):
        name = request.path_params["name"]
        body = await _json(request)
        environment = body.get("environment")
        try:
            action = desk_secrets.set(name, environment, body.get("value"), body.get("purpose"))
        except SecretError as e:
            return JSONResponse({"error": str(e)}, status_code=400)
        registro.add(DESK, f"Segreto {name} {action}{per_environment(environment)}")
        return JSONResponse({"ok": True})

    async def secret_delete(request):
        name, environment = request.path_params["name"], request.query_params.get("environment") or None
        try:
            desk_secrets.delete(name, environment)
        except SecretError as e:
            return JSONResponse({"error": str(e)}, status_code=404)
        registro.add(DESK, f"Segreto {name} cancellato{per_environment(environment)}")
        return JSONResponse({"ok": True})

    async def secret_reveal(request):
        # The eye: the value goes to the page only, and using it is not an event.
        body = await _json(request)
        try:
            value = desk_secrets.reveal(request.path_params["name"], body.get("environment"))
        except SecretError as e:
            return JSONResponse({"error": str(e)}, status_code=404)
        return JSONResponse({"value": value}, headers={"Cache-Control": "no-store"})

    async def connection_read(request):
        return JSONResponse(connection.snapshot())

    async def confirmations_list(request):
        return JSONResponse(confirmations.snapshot())

    async def confirmation_read(request):
        try:
            c = confirmations.get(request.path_params["id"])
        except KeyError:
            return JSONResponse({"error": NO_CONFIRMATION}, status_code=404)
        return JSONResponse({"now": clock.now(), "confirmation": c})

    async def confirmation_answer(request):
        # Sì or No, from the Conferme section only: the page shows the buttons nowhere else.
        answer = (await _json(request)).get("answer")
        if answer not in ("yes", "no"):
            return JSONResponse({"error": 'La risposta è "yes" o "no"'}, status_code=400)
        try:
            c = confirmations.answer(request.path_params["id"], answer == "yes")
        except KeyError:
            return JSONResponse({"error": NO_CONFIRMATION}, status_code=404)
        except Closed as e:
            return JSONResponse({"error": ALREADY_CLOSED, "confirmation": e.confirmation}, status_code=409)
        return JSONResponse({"now": clock.now(), "confirmation": c})

    async def clients_list(request):
        if not host_clients.present():
            return JSONResponse({"helper": False, "clients": [], "message": NO_HELPER})
        try:
            result = await host_clients.run("list")
        except HostError as e:
            return JSONResponse({"error": str(e)}, status_code=503)
        return JSONResponse({"helper": True, "clients": result["clients"]})

    async def clients_action(request):
        body = await _json(request)
        try:
            result = await host_clients.run(request.path_params["action"], body.get("clients") or [])
        except ValueError as e:
            return JSONResponse({"error": str(e)}, status_code=400)
        except HostError as e:
            return JSONResponse({"error": str(e)}, status_code=503)
        return JSONResponse(result)

    async def host_work(request):
        job = await host_clients.next_job()
        return JSONResponse(job) if job else Response(status_code=204)

    async def host_work_done(request):
        found = host_clients.finish(request.path_params["job"], await _json(request))
        return JSONResponse({"ok": found}, status_code=200 if found else 404)

    def connection_action(action):
        async def endpoint(request):
            body = await _json(request)
            try:
                await action(body)
            except StepError as e:
                return JSONResponse({"error": str(e)}, status_code=400)
            except Busy as e:
                return JSONResponse({"error": str(e)}, status_code=409)
            return JSONResponse(connection.snapshot())

        return endpoint

    async def stream(request):
        cookie = request.cookies[COOKIE]

        async def sse():
            # Snapshot and listening start together, with no await between them: no row is lost or doubled. The
            # page reads the Collegamento once it has the snapshot; from then on each change comes here.
            with events.listen() as queue:
                yield _sse("rows", registro.rows())
                while True:
                    try:
                        item = await asyncio.wait_for(queue.get(), HEARTBEAT)
                    except TimeoutError:
                        item = ()
                    # None: the Desk is stopping, the page reconnects to the next one on its own. Checked at every
                    # wake-up: after Rigenera an open page gets nothing more.
                    if item is None or not page_key.cookie_matches(cookie):
                        return
                    yield _sse(*item) if item else ": \n\n"

        return StreamingResponse(sse(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    app = Starlette(
        routes=[
            Route("/healthz", healthz),
            Route("/login/link", new_one_time_link),
            Route("/login", open_one_time_link),
            Route("/", index),
            Route("/api/registro", registro_rows),
            Route("/api/setup", setup),
            Route("/api/setup/complete", setup_action(setup_complete), methods=["POST"]),
            Route("/api/setup/kibana/{environment}",
                  setup_action(lambda p, _: guided_setup.kibana(p["environment"])), methods=["POST"]),
            Route("/api/setup/{level}/check", setup_action(lambda p, _: guided_setup.check(p["level"])),
                  methods=["POST"]),
            Route("/api/setup/{level}/login", setup_action(lambda p, b: guided_setup.login(p["level"], b)),
                  methods=["POST"]),
            Route("/api/config", config_read),
            Route("/api/config", config_change, methods=["PUT"]),
            Route("/api/config/export", config_export),
            Route("/api/config/import", config_import, methods=["POST"]),
            Route("/api/secrets", secrets_list),
            Route("/api/secrets/{name}", secret_set, methods=["PUT"]),
            Route("/api/secrets/{name}", secret_delete, methods=["DELETE"]),
            Route("/api/secrets/{name}/reveal", secret_reveal, methods=["POST"]),
            Route("/api/connection", connection_read),
            Route("/api/confirmations", confirmations_list),
            Route("/api/confirmations/{id:int}", confirmation_read),
            Route("/api/confirmations/{id:int}", confirmation_answer, methods=["POST"]),
            Route("/api/connection/connect", connection_action(lambda _: connection.connect()), methods=["POST"]),
            Route("/api/connection/step", connection_action(connection.submit), methods=["POST"]),
            Route("/api/connection/close", connection_action(lambda b: connection.close(b.get("step"))),
                  methods=["POST"]),
            Route("/api/clients", clients_list),
            Route("/api/clients/{action:str}", clients_action, methods=["POST"]),
            Route("/host/work", host_work),
            Route("/host/work/{job:int}", host_work_done, methods=["POST"]),
            Route("/api/stream", stream),
            Route("/api/page-key/regenerate", regenerate, methods=["POST"]),
        ]
    )
    return _BehindPageKey(app, page_key, origin)


def _set_cookie(response, page_key):
    response.set_cookie(COOKIE, page_key.cookie(), max_age=COOKIE_MAX_AGE, path="/", httponly=True, samesite="strict")


def _bearer_matches(request, page_key):
    scheme, _, presented = request.headers.get("authorization", "").partition(" ")
    return scheme.lower() == "bearer" and bool(presented) and page_key.matches(presented)


async def _json(request):
    try:
        body = await request.json()
    except ValueError:
        body = None
    return body if isinstance(body, dict) else {}


class _BehindPageKey:
    def __init__(self, app, page_key, origin):
        self.app = app
        self.page_key = page_key
        self.origin = origin

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        request = Request(scope)
        changes = request.method not in SAFE_METHODS
        if scope["path"].startswith(HOST_PATHS):
            if not _bearer_matches(request, self.page_key):
                return await _locked(401)(scope, receive, send)
            return await self.app(scope, receive, send)
        if scope["path"] in OPEN_PATHS and not changes:
            return await self.app(scope, receive, send)
        cookie = request.cookies.get(COOKIE)
        if cookie is None or not self.page_key.cookie_matches(cookie):
            return await _locked(403 if changes else 401)(scope, receive, send)
        if changes and request.headers.get("origin") != self.origin:
            # The cookie alone is not enough: another page on 127.0.0.1 (any port is the same site) could send it.
            return await PlainTextResponse("Origine non ammessa", status_code=403)(scope, receive, send)
        return await self.app(scope, receive, send)
