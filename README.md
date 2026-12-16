# TIM Desk

A podman container `tim-desk` that will hold the 1st level, the 2nd level and the gcloud login, with three local
entry points on `127.0.0.1` only:

| Port   | Listener    | Today                                         |
|--------|-------------|-----------------------------------------------|
| `8479` | page        | the page behind the page key (see below); `GET /healthz` without it: 200 as soon as the server is up, whatever the levels |
| `8480` | agent lane  | nothing yet                                    |
| `8481` | user lane   | nothing yet                                    |

The spec is issue #2; terms follow [GLOSSARY.md](GLOSSARY.md). All access data (matricola, PSK, hosts, paths,
tokens) is Desk configuration, never code.

## Layout

- `tim_desk/`: the Python (Starlette) application. `desk.py` builds the three listeners over the levels supervisor,
  the TIM upstreams and the clock; `__main__.py` serves them and, on SIGTERM or SIGINT, closes the listeners, stops
  the levels and exits 0, well within the container's 30 s `--stop-timeout`. In the container the listeners bind
  only the container's address on the podman network, never an address a level adds.
  - `page.py`: the page listener, its one-time links, the cookie and the `Origin` check; `static/index.html`: the
    page (look and layout of variant D of the base page prototype).
  - `page_key.py`: the page key in `secrets.json` of the `tim-desk-secrets` volume (`/var/lib/tim-desk`);
    `python -m tim_desk.page_key` prints it.
  - `registro.py`: the Registro, in memory, in time order.
- `tests/`: `pytest` through the one seam: the three listeners driven in-process, with a fake levels supervisor,
  fake upstream TIM hosts and a fake clock (`tests/conftest.py`).
- `scripts/prepare-machine.ps1`: gets the podman machine ready, for the build and for every start: exports the
  Zscaler root CA from the Windows store into `certs\` (ignored by git) if missing, starts the machine if needed,
  installs the CA in it (only when it changed), sets its `eth0` to MTU 1500 and creates the podman network
  `tim-desk` with MTU 1500 if missing.
- `scripts/build.ps1`: builds the image `tim-desk`, with the Zscaler root CA installed.
- `scripts/start-desk.ps1`: the wrapper the tool-dashboard runs; `scripts/watchdog.ps1`: stops the container when
  the wrapper dies.
- `scripts/open-desk.ps1`: opens the page in Chrome, already unlocked (see below).
- `scripts/desk-clients.ps1`: sets up the host's clients; run it yourself, never from the agent. Today it creates
  the Start menu shortcut **TIM Desk > Apri TIM Desk**.

## Build

```powershell
.\scripts\build.ps1
```

## Start and stop from the tool-dashboard

The entry in `%LOCALAPPDATA%\tool-dashboard\config.json` (or **Aggiungi** in the dashboard), with `cwd` set to
this checkout:

```json
{
  "id": "tim-desk",
  "title": "TIM Desk",
  "description": "VPN TIM, corsie per agente e utente, pagina per evo.",
  "enabled": true,
  "autostart": false,
  "cwd": "<this checkout>",
  "command": "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
  "args": ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "scripts\\start-desk.ps1"],
  "env": {},
  "port": 8479,
  "url": "http://127.0.0.1:8479/",
  "healthPath": "/healthz",
  "confirmStop": true
}
```

**Avvia** runs `start-desk.ps1`, which:

1. runs `prepare-machine.ps1` (machine started if needed, Zscaler root CA, MTU 1500, network `tim-desk`);
2. creates the watchdog through WMI, outside the wrapper's process tree;
3. starts `open-desk.ps1`, which waits for the Desk and opens the page, already unlocked;
4. runs `podman run --rm --init --replace --name tim-desk --label tim-desk.session=<guid> --stop-timeout 30` in the
   foreground, with the three ports published on `127.0.0.1` and the volume `tim-desk-secrets` on
   `/var/lib/tim-desk`.

**Arresta** kills the wrapper's process tree (`taskkill /T /F`, no signal). The watchdog notices, runs
`podman stop -t 30` for the container with this session's label only, and the Desk shuts down cleanly. The watchdog
writes to `%LOCALAPPDATA%\tim-desk\logs\watchdog.log`. If the dashboard itself dies, the same happens.

Known limit: until the dashboard gets an optional `stopCommand`, the card shows "external" for the few seconds the
container takes to stop, and **Riavvia** right after **Arresta** can find the port still busy: press **Avvia** again
a few seconds later.

## The page and its key

The page and all its APIs answer only to a browser holding the cookie of the **page key**; anything else gets only
"Apri TIM Desk dal menu Start o dalla tool-dashboard". The key is one value in `secrets.json` of the volume
`tim-desk-secrets`, created at the first start; on the host only the Desk's own processes hold it, in memory, read
with `podman exec tim-desk /opt/desk/bin/python -m tim_desk.page_key`.

- A browser gets the cookie (`HttpOnly`, `SameSite=Strict`, valid until Rigenera, across Desk restarts) only from a
  one-time link `http://127.0.0.1:8479/login?code=…`, valid 60 s and used once. `open-desk.ps1` asks the Desk for
  one with the page key (`GET /login/link`, `Authorization: Bearer <key>`) and opens it in Chrome (`-Browser`;
  the default browser when Chrome is missing). The wrapper runs it at every start, the **Apri TIM Desk** shortcut
  whenever you want a new tab, without restarting the Desk. In the Desk's logs the code is masked.
- Every `POST` needs the cookie and `Origin: http://127.0.0.1:8479`, else 403.
- **Rigenera** in Configurazione replaces the key: every other open browser and every link not yet opened lose
  access, the browser that pressed it stays in. It is a Desk event in the Registro.

To create the shortcut, once:

```powershell
.\scripts\desk-clients.ps1
```

## Tests

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
.\.venv\Scripts\python -m pytest
```
