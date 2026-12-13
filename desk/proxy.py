# PROTOTYPE agent lane: GET http://127.0.0.1:8480/https://host/path?q sends that request from inside the Desk
# (through the TIM VPNs) after the guard. confirm answers 403 here: the confirmation page is not built yet.
# Upstream certificates are not verified, as the VM does today.
import http.client
import json
import ssl
import subprocess
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from guard import decide

LOG = deque(maxlen=200)
HOP = {"host", "connection", "proxy-connection", "keep-alive", "transfer-encoding", "content-length", "te",
       "upgrade", "proxy-authorization"}
CTX = ssl._create_unverified_context()


def sh(cmd: str) -> str:
    return subprocess.run(cmd, shell=True, capture_output=True, text=True).stdout.strip()


def status() -> dict:
    return {
        "vpn1": "INSTALLED" in sh("swanctl --list-sas --ike tim1 2>/dev/null"),
        "vpn2": bool(sh("pgrep -x openconnect")) and bool(sh("ip -br link show tun1 2>/dev/null")),
        "gcloud_account": sh("gcloud config get-value account 2>/dev/null"),
        "routes": sh("ip route").splitlines(),
        "resolv": sh("cat /etc/resolv.conf").splitlines(),
    }


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def reply(self, code: int, body: bytes, ctype: str = "application/json", headers=()):
        self.send_response(code)
        for k, v in headers:
            self.send_header(k, v)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def handle_any(self):
        if self.path == "/healthz":
            return self.reply(200, b'{"ok":true}')
        if self.path == "/status":
            return self.reply(200, json.dumps(status(), indent=2).encode())
        if self.path == "/log":
            return self.reply(200, json.dumps(list(LOG), indent=2).encode())
        if not self.path.startswith("/https://"):
            return self.reply(404, b'{"error":"use /https://host/path"}')
        url = self.path[1:]
        verdict, reason = decide(url, self.command)
        entry = {"at": time.strftime("%H:%M:%S"), "method": self.command, "url": url, "verdict": verdict,
                 "reason": reason}
        LOG.append(entry)
        print(json.dumps(entry), flush=True)
        if verdict != "allow":
            return self.reply(403, json.dumps({"verdict": verdict, "reason": reason}).encode(),
                              headers=[("X-Desk-Verdict", verdict)])
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else None
        u = urlsplit(url)
        headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP}
        started = time.monotonic()
        try:
            conn = http.client.HTTPSConnection(u.hostname, u.port or 443, context=CTX, timeout=60)
            conn.request(self.command, u.path + (f"?{u.query}" if u.query else ""), body=body, headers=headers)
            r = conn.getresponse()
            data = r.read()
        except OSError as e:
            entry["error"] = str(e)
            return self.reply(502, json.dumps({"verdict": "allow", "error": str(e)}).encode(),
                              headers=[("X-Desk-Verdict", "allow")])
        entry["status"] = r.status
        entry["ms"] = int((time.monotonic() - started) * 1000)
        out = [(k, v) for k, v in r.getheaders() if k.lower() not in HOP | {"content-type"}]
        out.append(("X-Desk-Verdict", "allow"))
        self.reply(r.status, data, r.getheader("Content-Type", "application/octet-stream"), out)

    do_GET = do_POST = do_PUT = do_DELETE = do_PATCH = do_HEAD = do_OPTIONS = handle_any


ThreadingHTTPServer(("0.0.0.0", 8480), Handler).serve_forever()
