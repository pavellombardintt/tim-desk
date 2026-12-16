"""The page listener (8479): the page and its APIs behind the page key."""

import asyncio
import json
import secrets
from importlib import resources

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, PlainTextResponse, StreamingResponse
from starlette.routing import Route

from tim_desk.registro import DESK

LOCKED = "Apri TIM Desk dal menu Start o dalla tool-dashboard"
COOKIE = "tim-desk-page"
COOKIE_MAX_AGE = 400 * 24 * 3600  # the longest a browser keeps a cookie: in practice, until Rigenera
LINK_TTL = 60
HEARTBEAT = 15
OPEN_PATHS = {"/healthz", "/login", "/login/link"}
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


def create_page(*, page_key, registro, clock, origin):
    links = _OneTimeLinks(clock)
    page_html = resources.files("tim_desk").joinpath("static/index.html").read_text(encoding="utf-8")

    async def healthz(request):
        # Up as soon as the server is: the tool-dashboard reads "the Desk is running", whatever the levels.
        return PlainTextResponse("ok")

    async def new_one_time_link(request):
        # Asked by the Desk's own processes on the host (wrapper, shortcut), which hold the page key.
        scheme, _, presented = request.headers.get("authorization", "").partition(" ")
        if scheme.lower() != "bearer" or not presented or not page_key.matches(presented):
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

    async def stream(request):
        cookie = request.cookies[COOKIE]

        async def events():
            # Snapshot and listening start together, with no await between them: no row is lost or doubled.
            with registro.listen() as queue:
                yield _sse("rows", registro.rows())
                while True:
                    try:
                        row = await asyncio.wait_for(queue.get(), HEARTBEAT)
                    except TimeoutError:
                        row = None
                    # Checked at every wake-up: after Rigenera an open page gets nothing more.
                    if not page_key.cookie_matches(cookie):
                        return
                    yield _sse("registro", row) if row else ": \n\n"

        return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    app = Starlette(
        routes=[
            Route("/healthz", healthz),
            Route("/login/link", new_one_time_link),
            Route("/login", open_one_time_link),
            Route("/", index),
            Route("/api/registro", registro_rows),
            Route("/api/stream", stream),
            Route("/api/page-key/regenerate", regenerate, methods=["POST"]),
        ]
    )
    return _BehindPageKey(app, page_key, origin)


def _set_cookie(response, page_key):
    response.set_cookie(COOKIE, page_key.cookie(), max_age=COOKIE_MAX_AGE, path="/", httponly=True, samesite="strict")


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
        if scope["path"] in OPEN_PATHS and not changes:
            return await self.app(scope, receive, send)
        cookie = request.cookies.get(COOKIE)
        if cookie is None or not self.page_key.cookie_matches(cookie):
            return await _locked(403 if changes else 401)(scope, receive, send)
        if changes and request.headers.get("origin") != self.origin:
            # The cookie alone is not enough: another page on 127.0.0.1 (any port is the same site) could send it.
            return await PlainTextResponse("Origine non ammessa", status_code=403)(scope, receive, send)
        return await self.app(scope, receive, send)
