import asyncio

import httpx
import pytest

from tim_desk.levels import LevelFailed
from tim_desk.messages import msg

ORIGIN = "http://127.0.0.1:8479"
POST = {"Origin": ORIGIN}
SHARED = {
    "level1": {
        "gateway": "vpn.example.test", "group": "GRUPPO", "user_domain": "DOMINIO",
        "domains": [".intranet.example.test"], "networks": ["10.0.0.0/8"],
    },
    "level2": {
        "server": "10.1.2.3", "pins": ["pin-sha256:abc="],
        "domains": ["gitlab.example.test", ".googleapis.example.test"], "networks": ["10.32.0.0/16"],
    },
    "pac_url": "http://pac.example.test:8080/tpac.pac",
    "clients": {"gitlab": "gitlab.example.test", "kube_clusters": ["collaudo=progetto-coll/europe-west4/cluster-coll"]},
}  # fmt: skip
# Latin-1, as the corporate one: "è" is one byte. myIpAddress() is the 1st level's address.
PAC = """// proxy aziendale è
function FindProxyForURL(url, host) {
  if (myIpAddress() == "10.200.0.7" && shExpMatch(host, "*.google.example.test"))
    return "PROXY morto.example.test:8080; PROXY muto.example.test:8080; PROXY proxy.example.test:8080";
  return "DIRECT";
}""".encode("latin-1")
TLS_HELLO = b"\x16\x03\x01\x00\x05hello"


@pytest.fixture
def desk_config():
    return {"shared": SHARED, "personal": {"matricola": "u000001"}}


async def _echo(reader, writer):
    while data := await reader.read(65536):
        writer.write(data)
        await writer.drain()
    writer.close()


async def _web(reader, writer):
    """A plain http server that answers with the request line it got."""
    first = (await reader.readuntil(b"\r\n\r\n")).split(b"\r\n")[0]
    writer.write(b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\n\r\n%s" % (len(first), first))
    await writer.drain()
    writer.close()


def _corporate_proxy(seen, status=200):
    async def handle(reader, writer):
        head = await reader.readuntil(b"\r\n\r\n")
        seen.append(head.decode().split("\r\n")[0])
        if status == 407:
            writer.write(b"HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Negotiate\r\n"
                         b"Content-Length: 0\r\n\r\n")  # fmt: skip
            await writer.drain()
            writer.close()
        elif head.startswith(b"CONNECT "):
            writer.write(b"HTTP/1.1 200 Connection established\r\n\r\n")
            await _echo(reader, writer)
        else:
            writer.write(b"HTTP/1.1 200 OK\r\nContent-Length: 9\r\n\r\nvia proxy")
            await writer.drain()
            writer.close()

    return handle


async def _connect(desk, *, level2=True, gcloud=True, pac=None):
    if pac:
        desk.upstreams.add("pac.example.test", lambda r: httpx.Response(200, content=pac))
    async with desk.unlocked_browser() as browser:
        await browser.put("/api/secrets/PSK_1_LIVELLO", json={"value": "psk-di-prova"}, headers=POST)
        await browser.put("/api/secrets/PASSWORD_2_LIVELLO", json={"value": "password-di-prova"}, headers=POST)
        await browser.post("/api/connection/connect", headers=POST)
        await browser.post("/api/connection/step", json={"otp": "111111"}, headers=POST)
        if level2:
            await browser.post("/api/connection/step", json={"otp": "222222"}, headers=POST)
            step = {"code": "4/codice"} if gcloud else {"skip": True}
            await browser.post("/api/connection/step", json=step, headers=POST)


async def _user_lane_rows(desk, count):
    """The Activity rows of the user lane, once there are `count` of them: a row comes when its connection ends."""
    async with desk.unlocked_browser() as browser:
        for _ in range(100):
            rows = [r for r in (await browser.get("/api/activity")).json()["rows"] if r["kind"] == "user lane"]
            if len(rows) >= count:
                return rows
            await asyncio.sleep(0.02)
    raise AssertionError(f"{len(rows)} user lane rows, not {count}")


async def _through(writer, reader, data):
    writer.write(data)
    await writer.drain()
    return await asyncio.wait_for(reader.readexactly(len(data)), 5)


async def test_connect_passes_tls_through_with_no_authentication_and_internet_works_with_the_levels_down(desk):
    desk.network.add("www.example.org", 443, _echo)

    status, _, reader, writer = await desk.tunnel("www.example.org:443")
    back = await _through(writer, reader, TLS_HELLO)
    writer.close()

    assert status == "HTTP/1.1 200 Connection established"
    assert back == TLS_HELLO
    assert desk.network.opened == ["www.example.org:443"]


async def test_plain_http_goes_to_the_host_in_origin_form(desk):
    desk.network.add("www.example.org", 80, _web)

    async with desk.through_user_lane() as client:
        r = await client.get("http://www.example.org/pagina?x=1")

    assert r.status_code == 200
    assert r.text == "GET /pagina?x=1 HTTP/1.1"


async def _hang_up(reader, writer):
    """A corporate proxy that takes the connection and closes it without answering."""
    await reader.readuntil(b"\r\n\r\n")
    writer.close()


async def test_the_corporate_pac_picks_the_exit_trying_its_proxies_in_order_until_one_answers(desk):
    seen = []
    desk.network.add("muto.example.test", 8080, _hang_up)
    desk.network.add("proxy.example.test", 8080, _corporate_proxy(seen))
    await _connect(desk, level2=False, pac=PAC)

    status, _, reader, writer = await desk.tunnel("console.google.example.test:443")
    back = await _through(writer, reader, TLS_HELLO)
    writer.close()
    async with desk.through_user_lane() as client:
        r = await client.get("http://www.google.example.test/")

    assert status == "HTTP/1.1 200 Connection established"
    assert back == TLS_HELLO
    assert seen == ["CONNECT console.google.example.test:443 HTTP/1.1", "GET http://www.google.example.test/ HTTP/1.1"]
    assert desk.network.opened[:3] == ["morto.example.test:8080", "muto.example.test:8080", "proxy.example.test:8080"]
    assert r.text == "via proxy"


async def test_a_407_from_the_corporate_proxy_becomes_a_502_with_an_explanation(desk):
    desk.network.add("proxy.example.test", 8080, _corporate_proxy([], status=407))
    await _connect(desk, level2=False, pac=PAC)

    status, body, _, _ = await desk.tunnel("console.google.example.test:443")
    async with desk.through_user_lane() as client:
        r = await client.get("http://www.google.example.test/")

    explanation = "corporate proxy proxy.example.test:8080 asks for TIM credentials"
    assert status == "HTTP/1.1 502 Bad Gateway"
    assert explanation in body
    assert r.status_code == 502
    assert explanation in r.text
    assert "proxy-authenticate" not in r.headers


async def test_hosts_of_a_level_that_is_down_get_an_immediate_503_with_the_reason(desk):
    desk.network.add("www.example.org", 443, _echo)
    level1_down = await desk.tunnel("app.intranet.example.test:443")
    await _connect(desk, level2=False)

    by_name = await desk.tunnel("gitlab.example.test:443")
    by_network = await desk.tunnel("10.32.0.9:443")
    async with desk.through_user_lane() as client:
        plain = await client.get("http://gitlab.example.test/")
    internet, _, _, writer = await desk.tunnel("www.example.org:443")
    writer.close()

    assert level1_down[:2] == ("HTTP/1.1 503 Service Unavailable", "TIM Desk: 1st level down\n")
    assert by_name[:2] == by_network[:2] == ("HTTP/1.1 503 Service Unavailable", "TIM Desk: 2nd level down\n")
    assert (plain.status_code, plain.text) == (503, "TIM Desk: 2nd level down\n")
    assert internet == "HTTP/1.1 200 Connection established"
    assert desk.network.opened == ["www.example.org:443"]


async def test_kube_token_is_an_exec_credential_from_the_gcloud_login(desk):
    await _connect(desk)

    r = await desk.user_lane.get("/kube/token")

    assert r.status_code == 200
    assert r.json() == {
        "apiVersion": "client.authentication.k8s.io/v1",
        "kind": "ExecCredential",
        "status": {"token": "ya29.token-di-prova", "expirationTimestamp": "2027-01-15T10:00:00Z"},
    }


async def test_kube_token_is_503_without_a_gcloud_login(desk):
    await _connect(desk, gcloud=False)

    r = await desk.user_lane.get("/kube/token")

    assert r.status_code == 503
    assert "gcloud" in r.text
    assert "gcloud_token" not in desk.levels.names()


async def test_an_expired_kube_token_marks_gcloud_as_expired_on_the_page(desk):
    await _connect(desk)
    desk.levels.tokens.append(LevelFailed("Reauthentication failed"))

    r = await desk.user_lane.get("/kube/token")
    async with desk.unlocked_browser() as browser:
        connection = (await browser.get("/api/connection")).json()

    assert r.status_code == 503
    assert connection["levels"]["gcloud"]["state"] == "expired"


async def test_kube_token_is_503_with_the_1st_level_down_and_gcloud_stays_logged_in(desk):
    await _connect(desk)
    async with desk.unlocked_browser() as browser:
        await browser.post("/api/connection/close", json={"step": "level1"}, headers=POST)
        desk.levels.calls.clear()

        r = await desk.user_lane.get("/kube/token")
        connection = (await browser.get("/api/connection")).json()

    assert (r.status_code, r.text) == (503, "TIM Desk: 1st level down\n")
    assert desk.levels.calls == []
    assert connection["levels"]["gcloud"]["state"] == "up"


async def test_each_configured_cluster_gets_a_tcp_forward_from_8482_to_its_endpoint(desk):
    desk.network.add("10.32.0.5", 443, _echo)
    await _connect(desk)

    clusters = (await desk.user_lane.get("/kube/clusters")).json()
    reader, writer = await asyncio.open_connection("127.0.0.1", desk.forward_ports[8482])
    back = await _through(writer, reader, TLS_HELLO)
    writer.close()

    collaudo = {"name": "collaudo", "port": 8482, "endpoint": "10.32.0.5", "ca": "Q0EtZGktcHJvdmE="}
    assert clusters == {"clusters": [collaudo]}
    assert back == TLS_HELLO
    asked = dict(desk.levels.calls)["gke_cluster"]
    assert (asked["project"], asked["location"], asked["name"]) == ("progetto-coll", "europe-west4", "cluster-coll")
    assert desk.levels.names().count("gke_cluster") == 1


async def test_each_connection_is_one_activity_row_of_the_user_lane(desk):
    desk.network.add("www.example.org", 443, _echo)

    _, _, reader, writer = await desk.tunnel("www.example.org:443", user_agent="git/2.47.1.windows.1")
    await _through(writer, reader, TLS_HELLO)
    desk.clock.advance(3)
    writer.close()
    [row] = await _user_lane_rows(desk, 1)

    assert row["client"] == "git"
    assert row["target"] == "www.example.org:443"
    assert row["outcome"] == msg("outcome_opened_direct")
    assert (row["bytes_out"], row["bytes_in"]) == (len(TLS_HELLO), len(TLS_HELLO))
    assert row["duration"] == 3
    assert row["message"] == msg(
        "user_lane_connection",
        client="git",
        target="www.example.org:443",
        outcome=msg("outcome_opened_direct"),
        bytes_out=msg("fmt_bytes", bytes=10),
        bytes_in=msg("fmt_bytes", bytes=10),
        duration=msg("fmt_duration", seconds=3),
    )
