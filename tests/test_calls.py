import json

import pytest

from tim_desk.messages import msg

POST = {"Origin": "http://127.0.0.1:8479"}
SHARED = {
    "environments": {
        "collaudo": {"hosts": ["svc-evo.example.test"], "kibana": ""},
        "produzione": {"hosts": [".prod.example.test"], "kibana": ""},
    },
}
COLLECTION = {
    "info": {
        "_postman_id": "c0ffee00-0000-4000-8000-000000000001",
        "name": "Wonderful",
        "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    "item": [
        {
            "name": "Login",
            "item": [
                {
                    "name": "Client Credentials",
                    "request": {
                        "method": "POST",
                        "header": [{"key": "transactionid", "value": "{{transactionID}}"}],
                        "body": {
                            "mode": "urlencoded",
                            "urlencoded": [
                                {"key": "client_id", "value": "mailbot", "type": "text"},
                                {"key": "client_secret", "value": "{{Mailbot Client Secret}}", "type": "text"},
                            ],
                        },
                        "url": {"raw": "{{login URL}}/token", "host": ["{{login URL}}"], "path": ["token"]},
                    },
                    "response": [],
                }
            ],
        },
        {
            "name": "Ordini",
            "request": {
                "method": "GET",
                "header": [],
                "auth": {"type": "bearer",
                         "bearer": [{"key": "token", "value": "{{Subject Token}}", "type": "string"}]},
                "url": {"raw": "{{orders URL}}/ordini?linea=1", "host": ["{{orders URL}}"], "path": ["ordini"],
                        "query": [{"key": "linea", "value": "1"}]},
            },
            "response": [],
        },
    ],
}  # fmt: skip


def _environment(name, values):
    return {
        "id": f"env-{name}", "name": name, "_postman_variable_scope": "environment",
        "values": [{"key": k, "value": v, "type": "default", "enabled": True} for k, v in values.items()],
    }  # fmt: skip


EVO = _environment("EVO", {
    "login URL": "http://svc-evo.example.test", "orders URL": "http://svc-evo.example.test",
    "Mailbot Client Secret": "", "Subject Token": "",
})  # fmt: skip


@pytest.fixture
def postman(tmp_path):
    folder = tmp_path / "postman"
    (folder / "collections").mkdir(parents=True)
    (folder / "environments").mkdir()
    (folder / "collections" / "Wonderful.postman_collection.json").write_text(json.dumps(COLLECTION, indent=2))
    (folder / "environments" / "EVO.postman_environment.json").write_text(json.dumps(EVO, indent=2))
    return folder


@pytest.fixture
def desk_config(tmp_path):
    return {"shared": SHARED, "personal": {"postman_folders": [str(tmp_path / "postman")]}}


def _service(seen, answer=b'{"ok":true}', content_type=b"application/json", status=b"200 OK"):
    """A plain http TIM service: notes each request (line, headers, body) and gives `answer`."""

    async def handle(reader, writer):
        head = await reader.readuntil(b"\r\n\r\n")
        lines = head.decode("latin-1").split("\r\n")
        headers = {k.strip().lower(): v.strip() for k, _, v in (line.partition(":") for line in lines[1:] if line)}
        body = await reader.readexactly(int(headers.get("content-length", 0)))
        seen.append({"line": lines[0], "headers": headers, "body": body.decode()})
        writer.write(b"HTTP/1.1 " + status + b"\r\nContent-Type: " + content_type
                     + b"\r\nContent-Length: %d\r\n\r\n" % len(answer) + answer)  # fmt: skip
        await writer.drain()
        writer.close()

    return handle


async def _call(browser, name):
    """The collection and the path of the call named `name`, as the tree of Calls gives them."""
    tree = (await browser.get("/api/calls")).json()

    def walk(items):
        for node in items:
            if node["name"] == name and "items" not in node:
                return node["path"]
            if found := walk(node.get("items", [])):
                return found

    for collection in tree["collections"]:
        if path := walk(collection["items"]):
            return collection["id"], path
    raise AssertionError(f"no call {name} in {tree}")


async def _send(browser, name, environment="EVO", change=None):
    collection, path = await _call(browser, name)
    call = (await browser.get(f"/api/calls/collections/{collection}/items/{path}")).json()["call"]
    if change:
        change(call)
    return await browser.post(
        "/api/calls/send",
        json={"collection": collection, "path": path, "postman_environment": environment, "call": call},
        headers=POST,
    )  # fmt: skip


async def test_invia_sends_a_call_of_the_postman_folders_through_the_user_lane_and_shows_the_answer(desk, postman):
    seen = []
    desk.network.add("svc-evo.example.test", 80, _service(seen, b'{"ordini":[7]}'))
    async with desk.unlocked_browser() as browser:
        r = await _send(browser, "Ordini")
        rows = (await browser.get("/api/activity")).json()["rows"]

    assert r.status_code == 200
    sent = r.json()
    assert sent["response"]["status"] == 200
    assert json.loads(sent["response"]["body"]) == {"ordini": [7]}
    assert sent["sent"]["method"] == "GET"
    assert sent["sent"]["url"] == "http://svc-evo.example.test/ordini?linea=1"
    assert seen[0]["line"] == "GET /ordini?linea=1 HTTP/1.1"
    assert desk.runtime.jobs[0]["proxy"] == f"http://127.0.0.1:{desk.user_lane_port}"
    lane = [row for row in rows if row["kind"] == "user lane"]
    assert lane[-1]["client"] == "Postman"
    assert lane[-1]["target"] == "svc-evo.example.test:80"


async def _secret(browser, name, environment, value):
    body = {"environment": environment, "value": value, "purpose": "client secret di Mailbot"}
    r = await browser.put(f"/api/secrets/{name}", json=body, headers=POST)
    assert r.status_code == 200


async def test_a_desk_secret_named_as_the_variable_fills_it_with_the_value_of_the_destination_hosts_environment(
    desk, postman
):
    (postman / "environments" / "GREEN.postman_environment.json").write_text(json.dumps(_environment("GREEN", {
        "login URL": "http://api.prod.example.test", "Mailbot Client Secret": "valore-nel-file",
    })))  # fmt: skip
    seen = []
    desk.network.add("svc-evo.example.test", 80, _service(seen))
    desk.network.add("api.prod.example.test", 80, _service(seen))
    async with desk.unlocked_browser() as browser:
        await _secret(browser, "MAILBOT_CLIENT_SECRET", "collaudo", "segreto-evo")
        await _secret(browser, "MAILBOT_CLIENT_SECRET", "produzione", "segreto-green")
        evo = await _send(browser, "Client Credentials", "EVO")
        green = await _send(browser, "Client Credentials", "GREEN")
        listed = next(s for s in (await browser.get("/api/secrets")).json()["secrets"]
                      if s["name"] == "MAILBOT_CLIENT_SECRET")  # fmt: skip

    assert seen[0]["body"] == "client_id=mailbot&client_secret=segreto-evo"
    assert seen[1]["body"] == "client_id=mailbot&client_secret=segreto-green"
    assert evo.json()["filled"] == [{"variable": "Mailbot Client Secret", "secret": "MAILBOT_CLIENT_SECRET"}]
    assert evo.json()["sent"]["body"] == "client_id=mailbot&client_secret={{secret:MAILBOT_CLIENT_SECRET}}"
    assert "segreto-green" not in green.text
    assert [v["last_used"] for v in listed["values"]] == [desk.clock.now(), desk.clock.now()]


async def test_a_host_in_no_environment_gets_no_desk_secret(desk, postman):
    (postman / "environments" / "ALTRO.postman_environment.json").write_text(json.dumps(_environment("ALTRO", {
        "login URL": "http://altro.example.test", "Mailbot Client Secret": "valore-nel-file",
    })))  # fmt: skip
    seen = []
    desk.network.add("altro.example.test", 80, _service(seen))
    async with desk.unlocked_browser() as browser:
        await _secret(browser, "MAILBOT_CLIENT_SECRET", "collaudo", "segreto-evo")
        r = await _send(browser, "Client Credentials", "ALTRO")

    assert seen[0]["body"] == "client_id=mailbot&client_secret=valore-nel-file"
    assert r.json()["filled"] == []
    assert r.json()["destination"] is None


def _login_script(pm):
    # As the Client Credentials test script of wf-configs.
    pm.environment["Subject Token"] = pm.response.json()["access_token"]
    pm.console.append(("log", "access_token saved in Subject Token"))


async def test_what_the_scripts_write_in_the_postman_environment_is_a_current_value_of_the_desk_not_of_the_file(
    desk, postman
):
    seen = []
    desk.network.add("svc-evo.example.test", 80, _service(seen, b'{"access_token":"eyJ.token-di-prova"}'))
    desk.runtime.test = _login_script
    file_before = (postman / "environments" / "EVO.postman_environment.json").read_text()
    async with desk.unlocked_browser() as browser:
        login = await _send(browser, "Client Credentials")
        desk.runtime.test = None
        await _send(browser, "Ordini")
        variables = (await browser.get("/api/calls/postman-environments/EVO/variables")).json()["variables"]
        revealed = (await browser.post("/api/calls/postman-environments/EVO/variables/reveal", headers=POST)).json()
        await browser.delete("/api/calls/postman-environments/EVO/variables", headers=POST)
        await _send(browser, "Ordini")

    assert login.json()["changed"] == [{"key": "Subject Token", "before": "", "after": "{{Subject Token}}"}]
    assert login.json()["console"] == [{"level": "log", "text": "access_token saved in Subject Token"}]
    assert seen[1]["headers"]["authorization"] == "Bearer eyJ.token-di-prova"
    assert "authorization" not in seen[2]["headers"]
    token = next(v for v in variables if v["key"] == "Subject Token")
    assert token == {"key": "Subject Token", "initial": "", "current": "***", "hidden": True, "desk_secret": None}
    assert next(v for v in revealed["variables"] if v["key"] == "Subject Token")["current"] == "eyJ.token-di-prova"
    assert (postman / "environments" / "EVO.postman_environment.json").read_text() == file_before


async def test_the_transaction_id_that_left_becomes_the_transaction_under_review_and_a_call_without_one_keeps_it(
    desk, postman
):
    desk.network.add("svc-evo.example.test", 80, _service([]))
    async with desk.unlocked_browser() as browser, desk.event_stream(browser) as stream:
        await stream.next()
        desk.runtime.prerequest = lambda pm: pm.variables.update(transactionID="4F2A9C0B1D3E5F7A9B1C3D5E")
        login = await _send(browser, "Client Credentials")
        events = [await stream.next() for _ in range(3)]
        desk.clock.advance(60)
        await _send(browser, "Ordini")
        under_review = (await browser.get("/api/transaction")).json()

    assert login.json()["transaction"] == "4F2A9C0B1D3E5F7A9B1C3D5E"
    expected = {"id": "4F2A9C0B1D3E5F7A9B1C3D5E", "environment": "collaudo", "at": desk.clock.now() - 60,
                "call": login.json()["id"]}  # fmt: skip
    assert ("transaction", expected) in events
    assert under_review == {"transaction": expected}


async def test_a_red_produzione_badge_comes_from_the_destination_host(desk, postman):
    (postman / "environments" / "GREEN.postman_environment.json").write_text(json.dumps(_environment("GREEN", {
        "login URL": "http://api.prod.example.test",
    })))  # fmt: skip
    async with desk.unlocked_browser() as browser:
        collection, path = await _call(browser, "Client Credentials")
        call = (await browser.get(f"/api/calls/collections/{collection}/items/{path}")).json()["call"]
        where = {
            env: (await browser.post("/api/calls/destination", json={
                "collection": collection, "path": path, "postman_environment": env, "call": call}, headers=POST)).json()
            for env in ("EVO", "GREEN")
        }  # fmt: skip

    assert where["EVO"] == {"url": "http://svc-evo.example.test/token", "host": "svc-evo.example.test",
                            "destination": "collaudo"}  # fmt: skip
    assert where["GREEN"]["destination"] == "produzione"


async def test_each_send_is_an_activity_row_that_links_to_its_call_history_entry(desk, postman):
    desk.network.add("svc-evo.example.test", 80, _service([], status=b"404 Not Found"))
    async with desk.unlocked_browser() as browser:
        desk.runtime.prerequest = lambda pm: pm.variables.update(transactionID="TID-REGISTRO")
        sent = (await _send(browser, "Client Credentials")).json()
        row = (await browser.get("/api/activity")).json()["rows"][-1]
        entry = (await browser.get(f"/api/calls/history/{row['call']}")).json()

    assert row["kind"] == "call"
    assert row["message"] == msg(
        "calls_sent_tx",
        method="POST",
        url="http://svc-evo.example.test/token",
        status=404,
        duration=msg("fmt_seconds", seconds=0.12),
        transaction="TID-REGISTRO",
    )
    assert row["status"] == 404
    assert row["postman_environment"] == "EVO"
    assert row["destination"] == "collaudo"
    assert entry == sent


async def test_the_call_history_filters_by_transaction_id_path_and_status(desk, postman):
    statuses = iter([b"200 OK", b"500 Internal Server Error", b"201 Created"])

    async def service(reader, writer):
        await _service([], status=next(statuses))(reader, writer)

    desk.network.add("svc-evo.example.test", 80, service)
    async with desk.unlocked_browser() as browser:
        for tid, name in (("TID-A1", "Client Credentials"), ("TID-B2", "Ordini"), ("TID-A3", "Ordini")):
            desk.runtime.prerequest = lambda pm, tid=tid: pm.variables.update(transactionID=tid)
            await _send(browser, name, change=lambda c: c["headers"].append(
                {"key": "transactionid", "value": "{{transactionID}}", "enabled": True}) if name == "Ordini" else None)
            desk.clock.advance(10)

        async def listed(query=""):
            r = await browser.get(f"/api/calls/history{query}")
            return [(e["transaction"], e["status"]) for e in r.json()["entries"]]

        everything = await listed()
        by_transaction = await listed("?transaction=tid-a")
        by_path = await listed("?path=/ordini")
        by_status = await listed("?status=5xx")
        by_code = await listed("?status=201")

    assert everything == [("TID-A3", 201), ("TID-B2", 500), ("TID-A1", 200)]
    assert by_transaction == [("TID-A3", 201), ("TID-A1", 200)]
    assert by_path == [("TID-A3", 201), ("TID-B2", 500)]
    assert by_status == [("TID-B2", 500)]
    assert by_code == [("TID-A3", 201)]


async def test_the_call_history_masks_secrets_by_key_and_by_value_and_the_eye_shows_what_left_and_came_back(
    desk, postman
):
    answer = b'{"access_token":"eyJ.token-di-prova","note":"segreto-evo"}'
    desk.network.add("svc-evo.example.test", 80, _service([], answer))
    desk.runtime.test = _login_script
    async with desk.unlocked_browser() as browser:
        await _secret(browser, "MAILBOT_CLIENT_SECRET", "collaudo", "segreto-evo")
        await _send(browser, "Client Credentials")
        desk.runtime.test = None
        sent = (await _send(browser, "Ordini")).json()
        login = (await browser.get("/api/calls/history/1")).json()
        revealed = (await browser.post(f"/api/calls/history/{sent['id']}/reveal", headers=POST)).json()
        rows = (await browser.get("/api/activity")).json()["rows"]

    assert json.loads(login["response"]["body"]) == {"access_token": "***", "note": "{{secret:MAILBOT_CLIENT_SECRET}}"}
    assert login["changed"] == [{"key": "Subject Token", "before": "", "after": "{{Subject Token}}"}]
    assert ["Authorization", "Bearer ***"] in sent["sent"]["headers"]
    assert ["Authorization", "Bearer eyJ.token-di-prova"] in revealed["sent"]["headers"]
    assert "eyJ.token-di-prova" not in json.dumps(rows)
    assert "segreto-evo" not in json.dumps(rows)


async def test_the_call_history_keeps_a_send_30_days(desk, postman):
    desk.network.add("svc-evo.example.test", 80, _service([]))
    async with desk.unlocked_browser() as browser:
        await _send(browser, "Ordini")
        desk.clock.advance(29 * 24 * 3600)
        await _send(browser, "Ordini")
        day_29 = [e["id"] for e in (await browser.get("/api/calls/history")).json()["entries"]]
        desk.clock.advance(2 * 24 * 3600)
        day_31 = [e["id"] for e in (await browser.get("/api/calls/history")).json()["entries"]]
        gone = await browser.get("/api/calls/history/1")

    assert day_29 == [2, 1]
    assert day_31 == [2]
    assert gone.status_code == 404
    assert gone.json() == {"error": msg("calls_not_in_history")}


async def test_the_call_history_keeps_a_response_body_up_to_1_mb(desk, postman):
    desk.network.add("svc-evo.example.test", 80, _service([], b"x" * (1024 * 1024 + 10), b"text/plain"))
    async with desk.unlocked_browser() as browser:
        sent = (await _send(browser, "Ordini")).json()
        entry = (await browser.get(f"/api/calls/history/{sent['id']}")).json()

    assert len(entry["response"]["body"]) == 1024 * 1024
    assert entry["response"]["cut"] is True
    assert entry["response"]["size"] == 1024 * 1024 + 10


async def test_a_call_that_does_not_leave_is_kept_with_the_runtimes_error(desk, postman):
    desk.runtime.error = "script: ReferenceError: foo is not defined"
    async with desk.unlocked_browser() as browser:
        sent = (await _send(browser, "Ordini")).json()
        errors = (await browser.get("/api/calls/history?status=errore")).json()["entries"]
        row = (await browser.get("/api/activity")).json()["rows"][-1]

    assert sent["response"] is None
    assert sent["error"] == "script: ReferenceError: foo is not defined"
    assert [e["id"] for e in errors] == [sent["id"]]
    assert row["message"] == msg(
        "calls_sent_error",
        method="GET",
        url="http://svc-evo.example.test/ordini?linea=1",
        status=msg("calls_sent_error_status"),
        duration=msg("fmt_seconds", seconds=0.0),
        error="script: ReferenceError: foo is not defined",
    )


async def test_an_edited_call_is_saved_back_into_its_own_file_leaving_the_rest_as_it_was(desk, postman):
    path = postman / "collections" / "Wonderful.postman_collection.json"
    async with desk.unlocked_browser() as browser:
        collection, at = await _call(browser, "Ordini")
        call = (await browser.get(f"/api/calls/collections/{collection}/items/{at}")).json()["call"]
        call["url"] = "{{orders URL}}/ordini?linea=2&stato=aperto"
        call["headers"].append({"key": "channel", "value": "{{Channel}}", "enabled": True})
        r = await browser.put(f"/api/calls/collections/{collection}/items/{at}",
                              json={"name": "Ordini", "call": call}, headers=POST)  # fmt: skip
        again = (await browser.get(f"/api/calls/collections/{collection}/items/{at}")).json()["call"]
        row = (await browser.get("/api/activity")).json()["rows"][-1]

    assert r.status_code == 200
    saved = json.loads(path.read_text())
    expected = json.loads(json.dumps(COLLECTION))
    expected["item"][1]["request"]["header"] = [{"key": "channel", "value": "{{Channel}}"}]
    expected["item"][1]["request"]["url"] = {
        "raw": "{{orders URL}}/ordini?linea=2&stato=aperto", "host": ["{{orders URL}}"], "path": ["ordini"],
        "query": [{"key": "linea", "value": "2"}, {"key": "stato", "value": "aperto"}],
    }  # fmt: skip
    assert saved == expected
    assert path.read_text().startswith('{\n  "info": {\n    "_postman_id"')
    assert again["url"] == "{{orders URL}}/ordini?linea=2&stato=aperto"
    assert row["message"] == msg("calls_saved", name="Ordini", file="Wonderful.postman_collection.json")


async def test_a_change_on_disk_shows_at_once_and_a_save_over_a_moved_call_is_refused(desk, postman):
    path = postman / "collections" / "Wonderful.postman_collection.json"
    async with desk.unlocked_browser() as browser:
        collection, at = await _call(browser, "Ordini")
        call = (await browser.get(f"/api/calls/collections/{collection}/items/{at}")).json()["call"]
        changed = json.loads(json.dumps(COLLECTION))
        changed["item"].reverse()
        path.write_text(json.dumps(changed, indent=2))
        tree = (await browser.get("/api/calls")).json()
        r = await browser.put(f"/api/calls/collections/{collection}/items/{at}",
                              json={"name": "Ordini", "call": call}, headers=POST)  # fmt: skip

    assert [node["name"] for node in tree["collections"][0]["items"]] == ["Ordini", "Login"]
    assert r.status_code == 409
    assert json.loads(path.read_text()) == changed


async def test_an_imported_collection_is_kept_by_the_desk_and_listed_with_the_folders(desk, postman):
    imported = {**COLLECTION, "info": {**COLLECTION["info"], "name": "Importata"}}
    async with desk.unlocked_browser() as browser:
        r = await browser.post("/api/calls/import", json={"name": "Importata.postman_collection.json",
                                                          "doc": imported}, headers=POST)  # fmt: skip
        bad = await browser.post("/api/calls/import", json={"name": "x.json", "doc": {"a": 1}}, headers=POST)
        tree = (await browser.get("/api/calls")).json()

    assert r.status_code == 200
    assert (desk.config_dir / "collections" / "Importata.postman_collection.json").is_file()
    assert [(c["name"], c["file"]) for c in tree["collections"]] == [
        ("Wonderful", f"{postman} › collections/Wonderful.postman_collection.json"),
        ("Importata", "importati › Importata.postman_collection.json"),
    ]
    assert tree["postman_environments"] == [
        {"name": "EVO", "file": f"{postman} › environments/EVO.postman_environment.json"}
    ]
    assert bad.status_code == 400


async def test_a_postman_folder_the_desk_cannot_see_is_listed_as_missing(desk, postman, tmp_path):
    async with desk.unlocked_browser() as browser:
        folders = [str(postman), str(tmp_path / "altrove")]
        await browser.put("/api/config", json={"personal": {"postman_folders": folders}}, headers=POST)
        tree = (await browser.get("/api/calls")).json()

    assert tree["missing"] == [str(tmp_path / "altrove")]


async def test_invia_needs_the_page_origin(desk, postman):
    async with desk.unlocked_browser() as browser:
        collection, at = await _call(browser, "Ordini")
        r = await browser.post("/api/calls/send", json={"collection": collection, "path": at,
                                                        "postman_environment": "EVO",
                                                        "call": {"method": "GET", "url": "x"}})  # fmt: skip

    assert r.status_code == 403
    assert desk.runtime.jobs == []


async def test_saving_keeps_the_files_line_ends_bom_and_what_the_editor_does_not_show(desk, postman):
    doc = json.loads(json.dumps(COLLECTION))
    # As Postman exports on Windows: CRLF, and form fields without a type.
    for field in doc["item"][0]["item"][0]["request"]["body"]["urlencoded"]:
        del field["type"]
    doc["item"][0]["item"][0]["request"]["description"] = "Login di Mailbot"
    path = postman / "collections" / "Wonderful.postman_collection.json"
    text = json.dumps(doc, indent="\t", ensure_ascii=False).replace("\n", "\r\n")
    original = b"\xef\xbb\xbf" + text.encode() + b"\r\n"
    path.write_bytes(original)
    async with desk.unlocked_browser() as browser:
        collection, at = await _call(browser, "Client Credentials")
        call = (await browser.get(f"/api/calls/collections/{collection}/items/{at}")).json()["call"]
        unchanged = await browser.put(f"/api/calls/collections/{collection}/items/{at}",
                                      json={"name": "Client Credentials", "call": call}, headers=POST)  # fmt: skip
        after_unchanged = path.read_bytes()
        call["body"]["form"][0]["value"] = "altro"
        await browser.put(f"/api/calls/collections/{collection}/items/{at}",
                          json={"name": "Client Credentials", "call": call}, headers=POST)  # fmt: skip

    assert unchanged.status_code == 200
    assert after_unchanged == original
    changed = [(a, b) for a, b in zip(original.split(b"\r\n"), path.read_bytes().split(b"\r\n")) if a != b]
    assert changed == [(b'\t' * 9 + b'"value": "mailbot"', b'\t' * 9 + b'"value": "altro"')]


async def test_the_path_variables_of_a_call_go_out_and_stay_in_the_file(desk, postman):
    doc = json.loads(json.dumps(COLLECTION))
    doc["item"].append({"name": "SIM", "request": {"method": "GET", "header": [], "url": {
        "raw": "{{orders URL}}/linee/:lineNumber/sim", "host": ["{{orders URL}}"],
        "path": ["linee", ":lineNumber", "sim"],
        "variable": [{"key": "lineNumber", "value": "{{Line Number}}", "description": "la linea"}],
    }}, "response": []})  # fmt: skip
    path = postman / "collections" / "Wonderful.postman_collection.json"
    path.write_text(json.dumps(doc, indent=2))
    (postman / "environments" / "EVO.postman_environment.json").write_text(json.dumps(_environment("EVO", {
        "orders URL": "http://svc-evo.example.test", "Line Number": "3331234567"})))  # fmt: skip
    seen = []
    desk.network.add("svc-evo.example.test", 80, _service(seen))
    async with desk.unlocked_browser() as browser:
        collection, at = await _call(browser, "SIM")
        call = (await browser.get(f"/api/calls/collections/{collection}/items/{at}")).json()["call"]
        await _send(browser, "SIM")
        call["url"] = "{{orders URL}}/linee/:lineNumber/sim?dettaglio=1"
        call["path_variables"][0]["value"] = "3339999999"
        await browser.put(f"/api/calls/collections/{collection}/items/{at}", json={"name": "SIM", "call": call},
                          headers=POST)  # fmt: skip
        await _send(browser, "SIM")

    assert call["path_variables"] == [{"key": "lineNumber", "value": "3339999999"}]
    assert seen[0]["line"] == "GET /linee/3331234567/sim HTTP/1.1"
    assert seen[1]["line"] == "GET /linee/3339999999/sim?dettaglio=1 HTTP/1.1"
    saved = json.loads(path.read_text())["item"][2]["request"]["url"]
    assert saved["variable"] == [{"key": "lineNumber", "value": "3339999999", "description": "la linea"}]


async def test_a_transaction_id_of_a_call_that_got_no_answer_does_not_become_the_transaction_under_review(
    desk, postman
):
    desk.network.add("svc-evo.example.test", 80, _service([]))
    async with desk.unlocked_browser() as browser:
        desk.runtime.prerequest = lambda pm: pm.variables.update(transactionID="TID-PARTITA")
        await _send(browser, "Client Credentials")
        desk.runtime.prerequest = lambda pm: pm.variables.update(transactionID="TID-MAI-PARTITA")
        desk.runtime.error = "richiesta: connect ECONNREFUSED"
        failed = (await _send(browser, "Client Credentials")).json()
        under_review = (await browser.get("/api/transaction")).json()["transaction"]

    assert failed["transaction"] == "TID-MAI-PARTITA"
    assert under_review["id"] == "TID-PARTITA"


async def test_a_secret_variable_with_a_short_or_literal_value_does_not_break_the_call_history(desk, postman):
    (postman / "environments" / "EVO.postman_environment.json").write_text(json.dumps(_environment("EVO", {
        "orders URL": "http://svc-evo.example.test", "use_token": "true", "token_expires_in": "3600",
    })))  # fmt: skip
    desk.network.add("svc-evo.example.test", 80, _service([], b'{"ok":true,"durata":3600}'))
    async with desk.unlocked_browser() as browser:
        sent = await _send(browser, "Ordini")
        entry = await browser.get(f"/api/calls/history/{sent.json()['id']}")

    assert sent.status_code == 200
    assert entry.status_code == 200
    assert json.loads(entry.json()["response"]["body"]) == {"ok": True, "durata": 3600}


async def test_the_call_history_list_hides_the_secret_variables_in_the_url_too(desk, postman):
    desk.network.add("svc-evo.example.test", 80, _service([]))
    desk.runtime.test = _login_script
    async with desk.unlocked_browser() as browser:
        desk.network.add("svc-evo.example.test", 80, _service([], b'{"access_token":"eyJ.token-di-prova"}'))
        await _send(browser, "Client Credentials")
        desk.runtime.test = None
        await _send(browser, "Ordini", change=lambda c: c.update(url="{{orders URL}}/ordini?t={{Subject Token}}"))
        listed = (await browser.get("/api/calls/history")).json()["entries"]

    assert listed[0]["url"] == "http://svc-evo.example.test/ordini?t={{Subject Token}}"


async def test_the_disabled_query_parameters_of_a_call_are_listed_ticked_off_sent_once_ticked_and_kept_in_the_file(
    desk, postman
):
    doc = json.loads(json.dumps(COLLECTION))
    # As getCompanyInfo of wf-configs: the company is given by one of its parameters, all disabled in the file.
    doc["item"].append({"name": "Company info", "request": {"method": "GET", "header": [], "url": {
        "raw": "{{orders URL}}/company-info", "host": ["{{orders URL}}"], "path": ["company-info"],
        "query": [{"key": "companyFiscalCode", "value": "{{Company Fiscal Code}}", "disabled": True},
                  {"key": "lineNumber", "value": "{{Line Number}}", "disabled": True}],
    }}, "response": []})  # fmt: skip
    path = postman / "collections" / "Wonderful.postman_collection.json"
    path.write_text(json.dumps(doc, indent=2))
    (postman / "environments" / "EVO.postman_environment.json").write_text(json.dumps(_environment("EVO", {
        "orders URL": "http://svc-evo.example.test", "Company Fiscal Code": "01234567890"})))  # fmt: skip
    seen = []
    desk.network.add("svc-evo.example.test", 80, _service(seen))
    async with desk.unlocked_browser() as browser:
        collection, at = await _call(browser, "Company info")
        call = (await browser.get(f"/api/calls/collections/{collection}/items/{at}")).json()["call"]
        listed = json.loads(json.dumps(call["query"]))
        unchanged = await browser.put(f"/api/calls/collections/{collection}/items/{at}",
                                      json={"name": "Company info", "call": call}, headers=POST)  # fmt: skip
        file_unchanged = json.loads(path.read_text())
        # Ticked in the editor: the page puts it in the URL too.
        call["query"][0]["enabled"] = True
        call["url"] = "{{orders URL}}/company-info?companyFiscalCode={{Company Fiscal Code}}"
        await _send(browser, "Company info", change=lambda c: c.update(query=call["query"], url=call["url"]))
        await browser.put(f"/api/calls/collections/{collection}/items/{at}", json={"name": "Company info", "call": call},
                          headers=POST)  # fmt: skip

    assert listed == [
        {"key": "companyFiscalCode", "value": "{{Company Fiscal Code}}", "enabled": False},
        {"key": "lineNumber", "value": "{{Line Number}}", "enabled": False},
    ]
    assert unchanged.status_code == 200
    assert file_unchanged == doc
    assert seen[0]["line"] == "GET /company-info?companyFiscalCode=01234567890 HTTP/1.1"
    saved = json.loads(path.read_text())["item"][2]["request"]["url"]
    assert saved["raw"] == "{{orders URL}}/company-info?companyFiscalCode={{Company Fiscal Code}}"
    assert saved["query"] == [{"key": "companyFiscalCode", "value": "{{Company Fiscal Code}}"},
                              {"key": "lineNumber", "value": "{{Line Number}}", "disabled": True}]  # fmt: skip
