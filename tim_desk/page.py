"""The page listener (8479): the page and its APIs behind the page key."""

import asyncio
import json
import math
import os
import re
import secrets
from importlib import resources
from pathlib import Path

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, Response, StreamingResponse
from starlette.routing import Route

from tim_desk.configuration import ENVIRONMENTS, FIELDS, FIELDS_BY_PATH, ConfigError
from tim_desk.confirmations import Closed
from tim_desk.connection import Busy, StepError
from tim_desk.desk_secrets import SecretError, secret_activity_message
from tim_desk.host_clients import NO_HELPER, HostError, HostInputError
from tim_desk.messages import catalog, catalog_json, msg
from tim_desk.postman_files import Changed, FileError
from tim_desk.activity import DESK
from tim_desk.transaction_path import TransactionError

LOCKED = msg("page_locked")
ALREADY_CLOSED = msg("confirmation_already_closed")
NO_CONFIRMATION = msg("confirmation_unknown")
NO_CALL = msg("calls_not_in_history")
COOKIE = "tim-desk-page"
COOKIE_MAX_AGE = 400 * 24 * 3600  # the longest a browser keeps a cookie: in practice, until Regenerate
LINK_TTL = 60
HEARTBEAT = 15
OPEN_PATHS = {"/healthz", "/login", "/login/link"}
# Asked by the Desk's own processes on the host with the page key as a Bearer token, never by a browser.
HOST_PATHS = "/host/"
# What the notifier on the host turns into Windows toasts.
NOTIFIER_EVENTS = {"pending", "resolved"}
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

# A navigation from the page itself, not a redirect: a SameSite=Strict cookie is not sent on a redirect chain that
# started on another site (a link clicked elsewhere).
_ENTER = """<!doctype html><meta charset="utf-8"><title>TIM Desk</title>
<script>location.replace("/{route}")</script>"""
# Shown when a browser opens `/` or `/login` without the page key: picks Italian if the browser speaks Italian, else
# English, from the single message catalogue.
_LOCKED_HTML = """<!doctype html><meta charset="utf-8"><title>TIM Desk</title>
<p id="m" data-code="page_locked">{fallback}</p>
<script>const t={texts};const l=((navigator.languages&&navigator.languages[0])||navigator.language||"").toLowerCase().startsWith("it")?"it":"en";document.getElementById("m").textContent=t[l];</script>"""
# Where a one-time link may lead: a section of the page, with the id of what to show (a toast: #/conferme/<id>).
ROUTE = re.compile(r"[a-z]+(/\d+)?")


def _prefers_italian(request):
    header = (request.headers.get("accept-language") or "").strip().lower()
    return header.startswith("it")


def _locked(status, request=None):
    path = request.url.path if request is not None else "/api/"
    if request is not None and not path.startswith(("/api/", HOST_PATHS, "/login/link")):
        texts = {lang: catalog()[lang]["page_locked"] for lang in ("it", "en")}
        fallback = texts["it" if _prefers_italian(request) else "en"]
        html = _LOCKED_HTML.format(fallback=fallback, texts=json.dumps(texts, ensure_ascii=False))
        return HTMLResponse(html, status_code=status)
    return JSONResponse({"error": LOCKED}, status_code=status)


def _sse(event, data):
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


class _OneTimeLinks:
    def __init__(self, clock):
        self._clock = clock
        self._codes = {}

    def new(self, route=""):
        self._forget_expired()
        code = secrets.token_urlsafe(32)
        self._codes[code] = (self._clock.now() + LINK_TTL, route)
        return code

    def use(self, code):
        """The route the link leads to, or None if it is not a link of this Desk (any more)."""
        self._forget_expired()
        found = self._codes.pop(code, None)
        return found[1] if found else None

    def forget_all(self):
        self._codes.clear()

    def _forget_expired(self):
        now = self._clock.now()
        self._codes = {c: found for c, found in self._codes.items() if found[0] > now}


def _resolve_next_dir(explicit=None):
    if explicit is not None:
        p = Path(explicit)
        return p if (p / "index.html").is_file() else None
    override = os.environ.get("TIM_DESK_NEXT_DIR")
    if override:
        p = Path(override)
        return p if (p / "index.html").is_file() else None
    for candidate in (Path("/opt/desk/web"), Path(__file__).resolve().parent.parent / "web" / "dist"):
        if (candidate / "index.html").is_file():
            return candidate
    return None


def create_page(
    *, page_key, activity, events, desk_secrets, configuration, connection, levels_log, confirmations, guided_setup,
    host_clients, calls, under_review, transaction_paths, clock, origin, next_dir=None,
):
    links = _OneTimeLinks(clock)
    page_html = resources.files("tim_desk").joinpath("static/index.html").read_text(encoding="utf-8").replace(
        "__TIM_DESK_MESSAGES__", catalog_json().replace("</", "<\\/")
    )

    async def healthz(request):
        # Up as soon as the server is: the tool-dashboard reads "the Desk is running", whatever the levels.
        return PlainTextResponse("ok")

    async def new_one_time_link(request):
        # Asked by the Desk's own processes on the host (wrapper, shortcut, a toast's click), which hold the page key.
        if not _bearer_matches(request, page_key):
            return _locked(401, request)
        to = request.query_params.get("to", "")
        if to and not ROUTE.fullmatch(to):
            return JSONResponse({"error": msg("page_unknown_section", section=to)}, status_code=400)
        return JSONResponse({"url": f"{origin}/login?code={links.new(f'#/{to}' if to else '')}"})

    async def open_one_time_link(request):
        route = links.use(request.query_params.get("code", ""))
        if route is None:
            return _locked(401, request)
        activity.add(DESK, msg("page_opened_one_time_link"))
        response = HTMLResponse(_ENTER.format(route=route))
        _set_cookie(response, page_key)
        return response

    async def index(request):
        return HTMLResponse(page_html, headers={"Cache-Control": "no-store"})

    async def next_index(request):
        root = _resolve_next_dir(next_dir)
        if root is None:
            return PlainTextResponse("New page not built: run `npm run build` in web/.", status_code=503)
        return FileResponse(root / "index.html", headers={"Cache-Control": "no-store"})

    async def next_asset(request):
        root = _resolve_next_dir(next_dir)
        if root is None:
            return PlainTextResponse("New page not built: run `npm run build` in web/.", status_code=503)
        rel = request.path_params["path"]
        base = root.resolve()
        try:
            target = (base / rel).resolve()
        except OSError:
            return PlainTextResponse("Not found", status_code=404)
        if not target.is_relative_to(base) or not target.is_file():
            return PlainTextResponse("Not found", status_code=404)
        headers = (
            {"Cache-Control": "public, max-age=31536000, immutable"}
            if rel.startswith("assets/")
            else {"Cache-Control": "no-store"}
        )
        return FileResponse(target, headers=headers)

    async def regenerate(request):
        page_key.regenerate()
        links.forget_all()
        activity.add(DESK, msg("page_key_regenerated"))
        # The browser that pressed Regenerate stays in; every other one is out.
        response = JSONResponse({"ok": True})
        _set_cookie(response, page_key)
        return response

    async def activity_rows(request):
        return JSONResponse({"rows": activity.rows()})

    async def setup(request):
        # Until the guided setup is completed, and whenever mandatory data is missing, the page opens on it.
        return JSONResponse(guided_setup.status())

    def setup_action(action):
        async def endpoint(request):
            body = await _json(request)
            try:
                error = await action(request.path_params, body)
            except StepError as e:
                return JSONResponse({"error": e.message}, status_code=400)
            except Busy as e:
                return JSONResponse({"error": e.message}, status_code=409)
            # A failed check or a rejection is not a refused request: the step shows it and stays.
            return JSONResponse({**guided_setup.status(), "error": error})

        return endpoint

    async def setup_complete(params, body):
        guided_setup.complete()

    async def secrets_list(request):
        return JSONResponse({"secrets": desk_secrets.list()})

    async def config_read(request):
        fields = [
            {"path": f.dotted, "group": f.group, "kind": f.kind, "mandatory": f.mandatory}
            for f in FIELDS
        ]
        return JSONResponse({**configuration.read(), "fields": fields})

    async def config_change(request):
        body = await _json(request)
        try:
            changed = configuration.change({k: body[k] for k in ("shared", "personal") if k in body})
        except ConfigError as e:
            return JSONResponse({"error": e.message}, status_code=400)
        if changed:
            activity.add(DESK, msg("config_changed", fields=[FIELDS_BY_PATH[p].message for p in changed]))
        return JSONResponse({"ok": True, "changed": changed})

    async def config_export(request):
        return JSONResponse(
            configuration.shared(),
            headers={"Content-Disposition": 'attachment; filename="tim-desk-configurazione-condivisa.json"'},
        )

    async def config_import(request):
        body = await _json(request)
        if not isinstance(body.get("shared"), dict):
            return JSONResponse({"error": msg("config_not_shared_export")}, status_code=400)
        try:
            configuration.change({"shared": body["shared"]}, part="shared")
        except ConfigError as e:
            return JSONResponse({"error": e.message}, status_code=400)
        activity.add(DESK, msg("config_shared_imported"))
        return JSONResponse({"ok": True})

    async def secret_set(request):
        name = request.path_params["name"]
        body = await _json(request)
        environment = body.get("environment")
        try:
            action = desk_secrets.set(name, environment, body.get("value"), body.get("purpose"))
        except SecretError as e:
            return JSONResponse({"error": e.message}, status_code=400)
        activity.add(DESK, secret_activity_message(action, name, environment))
        return JSONResponse({"ok": True})

    async def secret_delete(request):
        name, environment = request.path_params["name"], request.query_params.get("environment") or None
        try:
            desk_secrets.delete(name, environment)
        except SecretError as e:
            return JSONResponse({"error": e.message}, status_code=404)
        activity.add(DESK, secret_activity_message("deleted", name, environment))
        return JSONResponse({"ok": True})

    async def secret_reveal(request):
        # The eye: the value goes to the page only, and using it is not an event.
        body = await _json(request)
        try:
            value = desk_secrets.reveal(request.path_params["name"], body.get("environment"))
        except SecretError as e:
            return JSONResponse({"error": e.message}, status_code=404)
        return JSONResponse({"value": value}, headers={"Cache-Control": "no-store"})

    async def connection_read(request):
        return JSONResponse(connection.snapshot())

    async def levels_log_read(request):
        return JSONResponse({"lines": levels_log.lines()})

    async def confirmations_list(request):
        return JSONResponse(confirmations.snapshot())

    async def confirmation_read(request):
        try:
            c = confirmations.get(request.path_params["id"])
        except KeyError:
            return JSONResponse({"error": NO_CONFIRMATION}, status_code=404)
        return JSONResponse({"now": clock.now(), "confirmation": c})

    async def confirmation_answer(request):
        # Yes or No, from the Confirmations section only: the page shows the buttons nowhere else.
        answer = (await _json(request)).get("answer")
        if answer not in ("yes", "no"):
            return JSONResponse({"error": msg("confirmation_invalid_answer")}, status_code=400)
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
            return JSONResponse({"error": e.message}, status_code=503)
        return JSONResponse({"helper": True, "clients": result["clients"]})

    async def clients_action(request):
        body = await _json(request)
        try:
            result = await host_clients.run(request.path_params["action"], body.get("clients") or [])
        except HostInputError as e:
            return JSONResponse({"error": e.message}, status_code=400)
        except HostError as e:
            return JSONResponse({"error": e.message}, status_code=503)
        return JSONResponse(result)

    async def host_work(request):
        job = await host_clients.next_job()
        return JSONResponse(job) if job else Response(status_code=204)

    async def host_work_done(request):
        found = host_clients.finish(request.path_params["job"], await _json(request))
        return JSONResponse({"ok": found}, status_code=200 if found else 404)

    def calls_endpoint(action):
        """A Calls API: a file gone or not valid is a 400, an entry gone a 404, a file changed meanwhile a 409."""

        async def endpoint(request):
            body = await _json(request) if request.method not in SAFE_METHODS else {}
            try:
                result = await action(request, body)
            except Changed:
                return JSONResponse({"error": msg("calls_collection_changed")}, status_code=409)
            except KeyError:
                return JSONResponse({"error": NO_CALL}, status_code=404)
            except FileError as e:
                return JSONResponse({"error": e.message}, status_code=400)
            return result if isinstance(result, Response) else JSONResponse(result)

        return endpoint

    async def calls_tree(request, body):
        return calls.tree()

    async def calls_item(request, body):
        return calls.item(request.path_params["collection"], request.path_params["path"])

    async def calls_save(request, body):
        if not isinstance(body.get("call"), dict) or not isinstance(body.get("name"), str):
            raise FileError("calls_missing_name_and_call")
        calls.save(request.path_params["collection"], request.path_params["path"], body["name"], body["call"])
        return {"ok": True}

    async def calls_import(request, body):
        return {"ok": True, "file": calls.import_file(body.get("name") or "imported.json", body.get("doc"))}

    def _call_of(body):
        if not isinstance(body.get("call"), dict):
            raise FileError("calls_missing_call")
        collection, path = body.get("collection"), str(body.get("path") or "")
        return collection, path, body.get("postman_environment") or None, body["call"]

    async def calls_destination(request, body):
        return calls.destination(*_call_of(body))

    async def calls_send(request, body):
        return await calls.send(*_call_of(body))

    async def calls_history(request, body):
        q = request.query_params
        return {"entries": calls.history(q.get("transaction", ""), q.get("path", ""), q.get("status", ""))}

    async def calls_entry(request, body):
        return calls.entry(request.path_params["id"])

    async def calls_entry_reveal(request, body):
        # The eye: the entry as it left and came back, to the page only.
        return JSONResponse(calls.entry(request.path_params["id"], reveal=True), headers={"Cache-Control": "no-store"})

    async def calls_variables(request, body):
        return {"variables": calls.variables(request.path_params["name"])}

    async def calls_variables_reveal(request, body):
        return JSONResponse({"variables": calls.variables(request.path_params["name"], reveal=True)},
                            headers={"Cache-Control": "no-store"})  # fmt: skip

    async def calls_variable_set(request, body):
        if not isinstance(body.get("value"), str):
            raise FileError("calls_missing_value")
        calls.set_current(request.path_params["name"], request.path_params["key"], body["value"])
        return {"ok": True}

    async def calls_variables_reset(request, body):
        calls.reset_current(request.path_params["name"])
        return {"ok": True}

    async def transaction_read(request):
        return JSONResponse({"transaction": under_review.get()})

    def transaction_endpoint(action):
        """A Transaction API: what Kibana or the Desk refuses comes back as {error} with its status."""

        async def endpoint(request):
            try:
                return JSONResponse(await action(request.query_params))
            except TransactionError as e:
                return JSONResponse({"error": e.message}, status_code=e.status)

        return endpoint

    async def transaction_path(q):
        return await transaction_paths.path(q.get("environment", ""), q.get("id", ""), q.get("window", "24h"),
                                            _number(q.get("at")))  # fmt: skip

    async def transaction_find(q):
        minutes = _number(q.get("minutes"))
        return await transaction_paths.find(q.get("environment", ""), q.get("proxy", ""), q.get("url", ""),
                                            _number(q.get("at")), 5 if minutes is None else minutes)  # fmt: skip

    async def transaction_choose(request):
        # A transaction typed in the Transaction section, or chosen from Trova: the one under review, in every section.
        body = await _json(request)
        tx, environment, at = str(body.get("id") or "").strip(), body.get("environment"), body.get("at")
        known_time = at is None or (isinstance(at, int | float) and not isinstance(at, bool) and math.isfinite(at))
        if not tx or environment not in ENVIRONMENTS or not known_time:
            return JSONResponse({"error": msg("tx_missing_fields")}, status_code=400)
        under_review.set(tx, environment=environment, at=at)
        return JSONResponse({"transaction": under_review.get()})

    def connection_action(action):
        async def endpoint(request):
            body = await _json(request)
            try:
                await action(body)
            except StepError as e:
                return JSONResponse({"error": e.message}, status_code=400)
            except Busy as e:
                return JSONResponse({"error": e.message}, status_code=409)
            return JSONResponse(connection.snapshot())

        return endpoint

    def event_stream(first, still_in, shown=lambda event, data: (event, data)):
        """`first()` (what there is now), then each event that `shown` lets through (None skips it), with a heartbeat.
        It ends when the Desk stops, and, checked at every wake-up, once `still_in()` says the key is gone (Regenerate).
        """

        async def sse():
            # `first` and listening start together, with no await between them: nothing is lost or doubled.
            with events.listen() as queue:
                for item in first():
                    yield _sse(*item)
                while True:
                    try:
                        item = await asyncio.wait_for(queue.get(), HEARTBEAT)
                    except TimeoutError:
                        item = ()
                    if item is None or not still_in():
                        return
                    if not item:
                        yield ": \n\n"
                    elif (item := shown(*item)) is not None:
                        yield _sse(*item)

        return StreamingResponse(sse(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    async def stream(request):
        cookie = request.cookies[COOKIE]
        # The page reads the Connection once it has the rows; from then on each change comes here. When the Desk
        # stops, the page reconnects to the next one on its own; after Regenerate it gets nothing more.
        return event_stream(lambda: [("rows", activity.rows())], lambda: page_key.cookie_matches(cookie))

    def _for_notifier(c):
        # Only what a toast shows: the request's details stay on the page.
        return {
            "id": c["id"], "sentence": c["sentence"], "technical": c["technical"],
            "expires_in": max(0, round(c["expires_at"] - clock.now())), "closed": c["closed"],
        }  # fmt: skip

    async def notifier_stream(request):
        key = request.headers["authorization"].partition(" ")[2]
        # The confirmations already pending first. After Regenerate the stream ends: the notifier reads the new key and
        # comes back.
        return event_stream(
            lambda: [("pending", _for_notifier(c)) for c in confirmations.snapshot()["pending"]],
            lambda: page_key.matches(key),
            lambda event, c: (event, _for_notifier(c)) if event in NOTIFIER_EVENTS else None,
        )

    app = Starlette(
        routes=[
            Route("/healthz", healthz),
            Route("/login/link", new_one_time_link),
            Route("/login", open_one_time_link),
            Route("/", index),
            Route("/next", next_index),
            Route("/next/", next_index),
            Route("/next/{path:path}", next_asset),
            Route("/api/activity", activity_rows),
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
            Route("/api/connection/log", levels_log_read),
            Route("/api/confirmations", confirmations_list),
            Route("/api/confirmations/{id:int}", confirmation_read),
            Route("/api/confirmations/{id:int}", confirmation_answer, methods=["POST"]),
            Route("/api/connection/connect", connection_action(lambda _: connection.connect()), methods=["POST"]),
            Route("/api/connection/step", connection_action(connection.submit), methods=["POST"]),
            Route("/api/connection/close", connection_action(lambda b: connection.close(b.get("step"))),
                  methods=["POST"]),
            Route("/api/calls", calls_endpoint(calls_tree)),
            Route("/api/calls/collections/{collection}/items/{path}", calls_endpoint(calls_item)),
            Route("/api/calls/collections/{collection}/items/{path}", calls_endpoint(calls_save), methods=["PUT"]),
            Route("/api/calls/import", calls_endpoint(calls_import), methods=["POST"]),
            Route("/api/calls/destination", calls_endpoint(calls_destination), methods=["POST"]),
            Route("/api/calls/send", calls_endpoint(calls_send), methods=["POST"]),
            Route("/api/calls/history", calls_endpoint(calls_history)),
            Route("/api/calls/history/{id:int}", calls_endpoint(calls_entry)),
            Route("/api/calls/history/{id:int}/reveal", calls_endpoint(calls_entry_reveal), methods=["POST"]),
            Route("/api/calls/postman-environments/{name}/variables", calls_endpoint(calls_variables)),
            Route("/api/calls/postman-environments/{name}/variables", calls_endpoint(calls_variables_reset),
                  methods=["DELETE"]),
            Route("/api/calls/postman-environments/{name}/variables/reveal", calls_endpoint(calls_variables_reveal),
                  methods=["POST"]),
            Route("/api/calls/postman-environments/{name}/variables/{key}", calls_endpoint(calls_variable_set),
                  methods=["PUT"]),
            Route("/api/transaction", transaction_read),
            Route("/api/transaction", transaction_choose, methods=["PUT"]),
            Route("/api/transaction/path", transaction_endpoint(transaction_path)),
            Route("/api/transaction/find", transaction_endpoint(transaction_find)),
            Route("/api/transaction/record", transaction_endpoint(
                lambda q: transaction_paths.record(q.get("environment", ""), q.get("key", "")))),
            Route("/api/transaction/record/bodies", transaction_endpoint(
                lambda q: transaction_paths.bodies(q.get("environment", ""), q.get("key", "")))),
            Route("/api/clients", clients_list),
            Route("/api/clients/{action:str}", clients_action, methods=["POST"]),
            Route("/host/work", host_work),
            Route("/host/work/{job:int}", host_work_done, methods=["POST"]),
            Route("/host/events", notifier_stream),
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


def _number(value):
    """A finite number of a query string, or None."""
    try:
        number = float(value) if value not in (None, "") else None
    except ValueError:
        return None
    return number if number is None or math.isfinite(number) else None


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
                return await _locked(401, request)(scope, receive, send)
            return await self.app(scope, receive, send)
        if scope["path"] in OPEN_PATHS and not changes:
            return await self.app(scope, receive, send)
        cookie = request.cookies.get(COOKIE)
        if cookie is None or not self.page_key.cookie_matches(cookie):
            return await _locked(403 if changes else 401, request)(scope, receive, send)
        if changes and request.headers.get("origin") != self.origin:
            # The cookie alone is not enough: another page on 127.0.0.1 (any port is the same site) could send it.
            return await JSONResponse({"error": msg("origin_not_allowed")}, status_code=403)(scope, receive, send)
        return await self.app(scope, receive, send)
