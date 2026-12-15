# PROTOTYPE user lane (ticket "Prototipo della corsia utente di TIM Desk"), on 8481:
# - CONNECT host:port in TLS passthrough and http:// requests in absolute form, without authentication (the agent
#   keeps off this lane by rule); the exit (direct or a corporate proxy) is what the corporate PAC answers for that URL;
# - GET /kube/token: the gcloud user token as an ExecCredential, for kubectl and Lens on the host;
# - KUBE_FORWARDS: plain TCP forwards to the private GKE endpoints, for Lens shell and port-forward.
# One log line per connection in /data/user-lane.log.
import asyncio
import json
import os
import re
import subprocess
import time

import pacparser

LOG_FILE = "/data/user-lane.log"
PAC_FILE = "/run/tpac.pac"
LANE_PORT = 8481
CORPORATE_AUTH = ("TIM Desk: the corporate proxy {exit} wants TIM credentials for {host}; the Desk does not send "
                  "them, so this host is out of reach from the TIM Desk profile\n")


def env(name: str) -> str:
    try:
        with open("/config/desk.env") as f:
            for line in f:
                key, _, value = line.strip().partition("=")
                if key == name:
                    return value.split("#")[0].strip().strip('"')
    except OSError:
        pass
    return ""


_pac = {"mtime": None}


def exits_for(url: str, host: str) -> list[tuple[str, int] | None]:
    """The PAC's answer as a list of exits to try in order: None = direct, (host, port) = proxy."""
    try:
        mtime = os.stat(PAC_FILE).st_mtime
    except OSError:
        return [None]
    if mtime != _pac["mtime"]:
        if _pac["mtime"] is not None:
            pacparser.cleanup()
        pacparser.init()
        vip = subprocess.run("ip -4 -o addr show dev eth0", shell=True, capture_output=True, text=True).stdout
        m = re.search(r"inet (\S+)/32", vip)
        if m:
            pacparser.setmyip(m.group(1))
        # the corporate PAC is Latin-1, parse_pac_file reads UTF-8
        with open(PAC_FILE, encoding="latin-1") as f:
            pacparser.parse_pac_string(f.read())
        _pac["mtime"] = mtime
    out = []
    for part in pacparser.find_proxy(url, host).split(";"):
        kind, _, where = part.strip().partition(" ")
        if kind.upper() == "DIRECT":
            out.append(None)
        elif kind.upper() in ("PROXY", "HTTP") and ":" in where:
            h, _, p = where.rpartition(":")
            out.append((h, int(p)))
    return out or [None]


def client_name(ua: str) -> str:
    for needle, name in (("Edg/", "Edge"), ("OPR/", "Opera"), ("Firefox/", "Firefox"), ("Chrome/", "Chrome"),
                         ("git/", "git"), ("kubectl", "kubectl"), ("curl/", "curl")):
        if needle in ua:
            return name
    return ua[:40] or "?"


def log(entry: dict):
    line = json.dumps(entry)
    print(line, flush=True)
    with open(LOG_FILE, "a") as f:
        f.write(line + "\n")


async def read_head(reader: asyncio.StreamReader) -> tuple[str, dict[str, str], bytes]:
    raw = await reader.readuntil(b"\r\n\r\n")
    lines = raw.decode("latin-1").split("\r\n")
    headers = {}
    for line in lines[1:]:
        if ":" in line:
            k, _, v = line.partition(":")
            headers[k.strip().lower()] = v.strip()
    return lines[0], headers, raw


async def pipe(reader, writer, counter: list, i: int):
    try:
        while data := await reader.read(65536):
            counter[i] += len(data)
            writer.write(data)
            await writer.drain()
        if writer.can_write_eof():
            writer.write_eof()
    except (ConnectionError, OSError):
        pass


async def splice(cr, cw, ur, uw, counter: list):
    await asyncio.gather(pipe(cr, uw, counter, 0), pipe(ur, cw, counter, 1))
    for w in (uw, cw):
        w.close()


async def open_exit(host: str, port: int, url: str):
    """Connects to host:port through the PAC's exits. Returns (reader, writer, exit label)."""
    errors = []
    for ex in exits_for(url, host):
        try:
            if ex is None:
                r, w = await asyncio.wait_for(asyncio.open_connection(host, port), 15)
                return r, w, "direct"
            r, w = await asyncio.wait_for(asyncio.open_connection(*ex), 15)
            return r, w, f"{ex[0]}:{ex[1]}"
        except (OSError, asyncio.TimeoutError) as e:
            errors.append(f"{'direct' if ex is None else ex[0]}: {e or 'timeout'}")
    raise OSError("; ".join(errors))


async def reply(writer, status: str, body: bytes = b"", extra: str = "", ctype: str = "text/plain"):
    writer.write(f"HTTP/1.1 {status}\r\n{extra}Content-Type: {ctype}\r\nContent-Length: {len(body)}\r\n"
                 f"Connection: close\r\n\r\n".encode() + body)
    await writer.drain()
    writer.close()


async def kube_token(writer, headers: dict):
    # the refresh of the user token goes to oauth2.googleapis.com, which only the corporate proxy reaches; gcloud's
    # proxy/* settings don't cover it, HTTPS_PROXY does
    proxy = next((e for e in exits_for("https://oauth2.googleapis.com/", "oauth2.googleapis.com") if e), None)
    child_env = dict(os.environ, **({"HTTPS_PROXY": f"http://{proxy[0]}:{proxy[1]}"} if proxy else {}))
    p = await asyncio.create_subprocess_exec("gcloud", "config", "config-helper", "--format=json",
                                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=child_env)
    out, err = await asyncio.wait_for(p.communicate(), 60)
    if p.returncode != 0:
        await reply(writer, "503 Service Unavailable", err[-2000:] or b"gcloud failed\n")
        return "gcloud failed"
    cred = json.loads(out)["credential"]
    body = json.dumps({"apiVersion": "client.authentication.k8s.io/v1", "kind": "ExecCredential",
                       "status": {"token": cred["access_token"], "expirationTimestamp": cred["token_expiry"]}})
    await reply(writer, "200 OK", body.encode(), ctype="application/json")
    return f"token until {cred['token_expiry']}"


async def lane(cr: asyncio.StreamReader, cw: asyncio.StreamWriter):
    started = time.monotonic()
    entry = {"at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "lane": "user"}
    counter = [0, 0]
    try:
        try:
            line, headers, raw = await asyncio.wait_for(read_head(cr), 30)
        except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ConnectionError):
            cw.close()
            return
        method, target, _ = (line.split(" ") + ["", ""])[:3]
        entry["client"] = client_name(headers.get("user-agent", ""))
        if target.startswith("/"):
            entry["target"] = f"{method} {target}"
            if target == "/healthz":
                await reply(cw, "200 OK", b'{"ok":true}', ctype="application/json")
                entry["outcome"] = "200"
            elif target == "/kube/token":
                entry["client"] = "Lens/kubectl"
                entry["outcome"] = await kube_token(cw, headers)
            else:
                await reply(cw, "404 Not Found", b"TIM Desk user lane: a proxy, not a web server\n")
                entry["outcome"] = "404"
            return
        if method == "CONNECT":
            host, _, port = target.rpartition(":")
            url = f"https://{host}/"
        elif target.startswith("http://"):
            m = re.match(r"http://([^/:]+)(?::(\d+))?(/.*)?$", target)
            if not m:
                await reply(cw, "400 Bad Request")
                return
            host, port, path = m.group(1), m.group(2) or "80", m.group(3) or "/"
            url = target
        else:
            await reply(cw, "400 Bad Request")
            return
        entry["target"] = f"{host}:{port}"
        try:
            ur, uw, entry["exit"] = await open_exit(host, int(port), url)
        except OSError as e:
            await reply(cw, "502 Bad Gateway", f"TIM Desk: {host}:{port} unreachable ({e})\n".encode())
            entry["outcome"], entry["error"] = "unreachable", str(e)
            return
        if entry["exit"] != "direct":
            # the corporate proxy sees the request as the client sent it
            if method == "CONNECT":
                uw.write(f"CONNECT {host}:{port} HTTP/1.1\r\nHost: {host}:{port}\r\n\r\n".encode())
                await uw.drain()
                status, _, _ = await asyncio.wait_for(read_head(ur), 30)
                if status.split(" ")[1:2] == ["407"]:
                    await reply(cw, "502 Bad Gateway", CORPORATE_AUTH.format(host=host, exit=entry["exit"]).encode())
                    entry["outcome"] = "corporate proxy 407"
                    uw.close()
                    return
                if " 200" not in status:
                    await reply(cw, "502 Bad Gateway", f"TIM Desk: {entry['exit']} answered {status}\n".encode())
                    entry["outcome"], entry["error"] = "unreachable", status
                    uw.close()
                    return
            else:
                head = rewrite(raw, line)
                uw.write(head)
                counter[0] += len(head)
                # the corporate proxy's 407 never reaches the client: the Desk does not hold TIM credentials
                up = asyncio.create_task(pipe(cr, uw, counter, 0))
                status, _, resp_head = await asyncio.wait_for(read_head(ur), 60)
                if status.split(" ")[1:2] == ["407"]:
                    up.cancel()
                    uw.close()
                    await reply(cw, "502 Bad Gateway", CORPORATE_AUTH.format(host=host, exit=entry["exit"]).encode())
                    entry["outcome"] = "corporate proxy 407"
                    return
                cw.write(resp_head)
                counter[1] += len(resp_head)
                entry["outcome"] = "open"
                await pipe(ur, cw, counter, 1)
                await up
                for w in (uw, cw):
                    w.close()
                return
        elif method != "CONNECT":
            head = rewrite(raw, f"{method} {path} {line.split(' ')[-1]}")
            uw.write(head)
            counter[0] += len(head)
        if method == "CONNECT":
            cw.write(b"HTTP/1.1 200 Connection established\r\n\r\n")
        await cw.drain()
        entry["outcome"] = "open"
        await splice(cr, cw, ur, uw, counter)
    except Exception as e:  # one broken connection must not stop the lane
        entry.setdefault("outcome", "error")
        entry["error"] = repr(e)
        cw.close()
    finally:
        if entry.get("target"):
            entry.update(bytes_out=counter[0], bytes_in=counter[1], s=round(time.monotonic() - started, 1))
            log(entry)


def rewrite(raw: bytes, first_line: str) -> bytes:
    """One request per connection: drops the hop-by-hop and Desk headers, asks the server to close afterwards."""
    keep = [first_line]
    for line in raw.decode("latin-1").split("\r\n")[1:]:
        name = line.partition(":")[0].strip().lower()
        if line and name not in ("proxy-authorization", "proxy-connection", "connection", "keep-alive"):
            keep.append(line)
    keep.append("Connection: close")
    return ("\r\n".join(keep) + "\r\n\r\n").encode("latin-1")


def forward(name: str, host: str, port: int):
    async def handle(cr, cw):
        started = time.monotonic()
        entry = {"at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "lane": "user", "client": "Lens/kubectl",
                 "target": f"{host}:{port}", "forward": name}
        counter = [0, 0]
        try:
            ur, uw = await asyncio.wait_for(asyncio.open_connection(host, port), 15)
            entry["outcome"] = "open"
            await splice(cr, cw, ur, uw, counter)
        except (OSError, asyncio.TimeoutError) as e:
            entry["outcome"], entry["error"] = "unreachable", str(e) or "timeout"
            cw.close()
        finally:
            entry.update(bytes_out=counter[0], bytes_in=counter[1], s=round(time.monotonic() - started, 1))
            log(entry)
    return handle


async def main():
    servers = [await asyncio.start_server(lane, "0.0.0.0", LANE_PORT, limit=65536)]
    # KUBE_FORWARDS=<context>=<local port>:<host>:<port>,...
    for item in filter(None, env("KUBE_FORWARDS").split(",")):
        name, _, spec = item.strip().partition("=")
        local, host, port = spec.split(":")
        servers.append(await asyncio.start_server(forward(name, host, int(port)), "0.0.0.0", int(local)))
    print(f"user lane on {LANE_PORT}, forwards: {env('KUBE_FORWARDS') or 'none'}", flush=True)
    await asyncio.gather(*(s.serve_forever() for s in servers))


asyncio.run(main())
