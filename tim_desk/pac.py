"""The corporate PAC: downloaded at Connetti, once the 1st level is up, it says for each URL whether to leave directly
or through a corporate proxy. The gcloud login reads it now; the user lane will."""

import logging

import httpx
import pacparser

DOWNLOAD_TIMEOUT = 20

log = logging.getLogger("tim_desk.pac")


class CorporatePac:
    def __init__(self, upstreams, clock):
        self._upstreams = upstreams
        self._clock = clock
        self._text = None
        self._at = None
        self._error = None
        self._my_ip = None

    def status(self):
        return {"at": self._at, "error": self._error}

    async def download(self, url, my_ip):
        """Fetches the PAC; on failure the previous one, if any, stays. Returns the error, or None."""
        self._my_ip = my_ip
        try:
            async with httpx.AsyncClient(transport=self._upstreams, timeout=DOWNLOAD_TIMEOUT) as client:
                r = await client.get(url)
                r.raise_for_status()
        except httpx.HTTPError as e:
            self._error = f"non scaricato da {url}: {e}"
            return self._error
        # The corporate PAC is Latin-1.
        self._text, self._at, self._error = r.content.decode("latin-1"), self._clock.now(), None
        return None

    def exits(self, url):
        """The exits to try in order: None for direct, (host, port) for a proxy. Direct without a PAC."""
        if self._text is None:
            return [None]
        host = httpx.URL(url).host
        try:
            pacparser.init()
            try:
                if self._my_ip:
                    pacparser.setmyip(self._my_ip)
                pacparser.parse_pac_string(self._text)
                answer = pacparser.find_proxy(url, host)
            finally:
                pacparser.cleanup()
        except Exception as e:
            log.warning("the PAC gives no answer for %s: %s", host, e)
            return [None]
        exits = []
        for part in answer.split(";"):
            kind, _, where = part.strip().partition(" ")
            if kind.upper() == "DIRECT":
                exits.append(None)
            elif kind.upper() == "PROXY" and ":" in where:
                h, _, p = where.strip().rpartition(":")
                exits.append((h, int(p)))
        return exits or [None]

    def https_proxy(self, url):
        """For a client that takes one proxy (gcloud's HTTPS_PROXY): the first proxy the PAC names, or None."""
        proxy = next((e for e in self.exits(url) if e), None)
        return f"http://{proxy[0]}:{proxy[1]}" if proxy else None
