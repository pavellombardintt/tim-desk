# TIM Desk

A podman container `tim-desk` that holds the 1st level, the 2nd level and the gcloud login, with three local
entry points on `127.0.0.1` only:

| Port   | Listener    | Today                                         |
|--------|-------------|-----------------------------------------------|
| `8479` | page        | the page behind the page key (see below), with Collegamento and Configurazione; `GET /healthz` without it: 200 as soon as the server is up, whatever the levels |
| `8480` | agent lane  | nothing yet                                    |
| `8481` | user lane   | nothing yet                                    |

The spec is issue #2; terms follow [GLOSSARY.md](GLOSSARY.md). All access data (matricola, PSK, hosts, paths,
tokens) is Desk configuration, never code.

## Layout

- `tim_desk/`: the Python (Starlette) application. `desk.py` builds the three listeners over the levels supervisor,
  the TIM upstreams and the clock; `__main__.py` serves them and, on SIGTERM or SIGINT, closes the listeners, logs
  off the 2nd level, closes the 1st and exits 0, well within the container's 30 s `--stop-timeout`. In the container
  the listeners bind only the container's address on the podman network, never an address a level adds.
  - `page.py`: the page listener, its one-time links, the cookie and the `Origin` check, and the APIs of
    Collegamento and Configurazione; `static/index.html`: the
    page (look and layout of variant D of the base page prototype).
  - `connection.py`: the steps of Connetti and Scollega (see Collegamento below), over the levels supervisor.
  - `guided_setup.py`: the guided setup (see Configurazione guidata below): which steps are done, the free checks
    and the logins of the levels, the Kibana test call, the "completed" mark.
  - `levels.py`: the levels supervisor: the 1st level with strongSwan, the 2nd level with
    `openconnect --protocol=pulse`, the gcloud login, the free checks before an OTP; one at a time, as
    `connection.py` asks.
    `container/`: what it needs in the image (charon's configuration, the 2nd level's routing scripts).
  - `pac.py`: the corporate PAC, downloaded at Connetti and read with `pacparser`.
  - `events.py`: what an open page is told as it happens (Registro rows, Collegamento changes), over `/api/stream`.
  - `page_key.py`: the page key in `secrets.json` of the `tim-desk-secrets` volume (`/var/lib/tim-desk`);
    `python -m tim_desk.page_key` prints it. `secrets_file.py` reads and writes that file (`0600`).
  - `desk_secrets.py`: the Desk secrets, in the same `secrets.json`: one value per environment, or one value for
    a network secret.
  - `configuration.py`: the configuration in `config.json`, split into shared and personal (see below).
  - `registro.py`: the Registro, in memory, in time order.
  - `log.py`: the pino log lines and the request log of the three listeners.
- `tests/`: `pytest` through the one seam: the three listeners driven in-process, with a fake levels supervisor,
  fake upstream TIM hosts and a fake clock (`tests/conftest.py`). The real strongSwan, openconnect and gcloud are
  checked by hand on the TIM network: [docs/manual-checks.md](docs/manual-checks.md).
- `scripts/prepare-machine.ps1`: gets the podman machine ready, for the build and for every start: exports the
  Zscaler root CA from the Windows store into `certs\` (ignored by git) if missing, starts the machine if needed,
  installs the CA in it (only when it changed), sets its `eth0` to MTU 1500 and creates the podman network
  `tim-desk` with MTU 1500 if missing.
- `scripts/build.ps1`: builds the image `tim-desk`, with the Zscaler root CA installed.
- `scripts/start-desk.ps1`: the wrapper that runs the Desk (from **Avvia TIM Desk** or the tool-dashboard);
  `scripts/stop-desk.ps1`: stops it cleanly; `scripts/watchdog.ps1`: stops the container when the wrapper dies;
  `scripts/pino.ps1`: the scripts' log lines.
- `scripts/open-desk.ps1`: opens the page in the default browser, already unlocked (see below).
- `scripts/desk-clients.ps1`: sets up the host's clients; run it yourself, never from the agent. It shows a
  checklist of the clients it can set up, each with what it does (`-Clients menu,…` chooses without asking).
  Today: `menu`, the Start menu folder **TIM Desk** with **Avvia TIM Desk**, **Arresta TIM Desk** and **Apri TIM
  Desk**. `-Remove` lists only what is set up on this PC, also what the prototype's version set (`git`: the git
  proxy towards the user lane; `kube`: the contexts, clusters and user `tim-desk`; `browser-<name>`: a TIM Desk
  browser profile, its shortcut and, with the last one, the PAC), lets you tick what to remove and asks to confirm.
  The configuration, the logs and the `tim-desk-secrets` volume always stay. Close a TIM Desk profile before
  removing it.

## Build

```powershell
.\scripts\build.ps1
```

## Start and stop

Once, create the Start menu shortcuts:

```powershell
.\scripts\desk-clients.ps1
```

- **Avvia TIM Desk** runs `start-desk.ps1` in a minimized window, "TIM Desk - chiudi questa finestra per
  fermarlo", that shows the Desk's log lines: the Desk runs while the window is open. If the Desk does not start
  (podman machine not ready, no image), a message box says why. If the Desk is already running, it only opens the
  page.
- **Arresta TIM Desk** runs `stop-desk.ps1`: `podman stop -t 30 tim-desk`. The Desk shuts down cleanly, the
  wrapper's `podman run` returns with 0 and its window closes. Closing the window stops the Desk too.
- **Apri TIM Desk** runs `open-desk.ps1`: a new tab of the page, already unlocked, without restarting the Desk.

`start-desk.ps1`:

1. runs `prepare-machine.ps1` (machine started if needed, Zscaler root CA, MTU 1500, network `tim-desk`);
2. if a container `tim-desk` is already running, opens the page and exits 0: a second `podman run --replace`
   would kill the running Desk;
3. creates the watchdog through WMI, outside the wrapper's process tree;
4. starts `open-desk.ps1`, which waits for the Desk and opens the page, already unlocked;
5. runs `podman run --rm --init --replace --name tim-desk --label tim-desk.session=<guid> --stop-timeout 30` in the
   foreground, with `NET_ADMIN` and `/dev/net/tun` for the levels, the three ports published on `127.0.0.1`, the
   volume `tim-desk-secrets` on `/var/lib/tim-desk` and `%LOCALAPPDATA%\tim-desk` (created if missing) on `/config`.

When the wrapper dies without the stop command (its window closed, its tree killed, or the tool-dashboard dead),
the watchdog notices, runs `podman stop -t 30` for the container with this session's label only, and the Desk
shuts down cleanly. The watchdog writes to `%LOCALAPPDATA%\tim-desk\logs\watchdog.log`.

### From the tool-dashboard (optional)

The same scripts, behind the dashboard's buttons. The entry in `%LOCALAPPDATA%\tool-dashboard\config.json` (or
**Aggiungi** in the dashboard), with `cwd` set to this checkout:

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
  "confirmStop": true,
  "stopCommand": "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
  "stopArgs": ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "scripts\\stop-desk.ps1"],
  "openCommand": "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
  "openArgs": ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "scripts\\open-desk.ps1", "-Print"]
}
```

**Avvia** runs `start-desk.ps1`. **Arresta** and **Riavvia** run the `stopCommand`, `stop-desk.ps1`; the wrapper
exits 0, so the ports are free when Riavvia starts it again. If the wrapper does not exit within 15 s, the dashboard
kills its process tree. **Apri** runs the `openCommand`, `open-desk.ps1 -Print`, which hands the dashboard a
one-time link; the dashboard opens it in a new tab of the browser where you clicked Apri (Chrome, Edge, Firefox),
and keeps it out of its log. Without the `openCommand` the dashboard would open the bare URL, which has no page key.

## Logs

Everything the Desk and its scripts write is one pino JSON line per event (`level`, `time`, `pid`, `hostname`,
`name`, `msg`), the format TIM Release Desk and the ticket board write and the tool-dashboard formats. `name` says
who wrote it: `desk` (the application in the container), `wrapper`, `machine`, `open-desk`, `stop-desk`,
`watchdog <session>`. Each request to the three listeners is an `incoming request` and a `request completed` line
sharing a `reqId`, with `listener` set to `page`, `agent lane` or `user lane`; the dashboard hides its own checks of
`/healthz`. Only podman's own messages, if any, stay plain text.

## The page and its key

The page and all its APIs answer only to a browser holding the cookie of the **page key**; anything else gets only
"Questo browser non ha la chiave della pagina: apri TIM Desk dal menu Start (TIM Desk > Apri TIM Desk) o con Apri
nella tool-dashboard". The key is one value in `secrets.json` of the volume
`tim-desk-secrets`, created at the first start; on the host only the Desk's own processes hold it, in memory, read
with `podman exec tim-desk /opt/desk/bin/python -m tim_desk.page_key`.

- A browser gets the cookie (`HttpOnly`, `SameSite=Strict`, valid until Rigenera, across Desk restarts) only from a
  one-time link `http://127.0.0.1:8479/login?code=…`, valid 60 s and used once. `open-desk.ps1` asks the Desk for
  one with the page key (`GET /login/link`, `Authorization: Bearer <key>`) and opens it in the default browser
  (`-Browser` names another one, `-Print` only writes the link). The wrapper runs it at every start, **Apri** in the
  tool-dashboard (with `-Print`: the link opens in the browser where you clicked) and the **Apri TIM Desk**
  shortcut whenever you want a new tab, without restarting the Desk. The cookie belongs
  to the browser that opened the link: another browser, or another Chrome instance such as a TIM Desk profile,
  needs its own. In the Desk's logs the code is masked.
- Every `POST` needs the cookie and `Origin: http://127.0.0.1:8479`, else 403.
- **Rigenera** in Configurazione replaces the key: every other open browser and every link not yet opened lose
  access, the browser that pressed it stays in. It is a Desk event in the Registro.

## Collegamento

The Desk starts with both levels down; nothing touches the TIM network until **Connetti** in the Collegamento
section. Connetti asks, one step at a time, only for what cannot be saved:

1. the PSK of the 1st level, only if `PSK_1_LIVELLO` is not set (it is saved as that secret);
2. the PingID OTP of the 1st level, for the user `<user domain>\<matricola>`. strongSwan tries user and OTP once:
   a rejection at XAuth stops Connetti with
   "Il 1° livello ha rifiutato il login: OTP sbagliata, oppure il tuo utente è già collegato da un'altra parte (per
   esempio con FortiClient)." The 1st level takes one session per user: the Desk and FortiClient cannot be up
   together. Once
   the 1st level is up, the corporate PAC is downloaded from the shared configuration's **URL del PAC**;
3. a new PingID OTP for the 2nd level, with the saved `PASSWORD_2_LIVELLO`. The password is asked only when it is
   missing or the 2nd level rejects it, and saved once accepted; a rejected OTP asks only a new OTP. A session left
   on the server by an unclean stop ("Session limit reached") is killed, with a Registro line saying when it was
   opened and from which address;
4. the gcloud login: the Google link and a field for the code, through the proxy the PAC names for Google's APIs.
   **Salta** skips it.

Each level shows its state and how long it has been up; the lights at the bottom of the navigation (Container, 1°
livello, 2° livello, gcloud, Proxy) say the same from any section, and a `!` on Collegamento means a step waits for
you. **Scollega** logs off the 2nd level, then closes the 1st, and leaves the Desk running. Levels up and down,
rejections and the killed session are Desk events in the Registro. On SIGTERM (Arresta) the Desk does the same as
Scollega before exiting. The page says "2° livello"; Ivanti appears only in technical details and events.

Drops, Ricollega and the gcloud expiry come with issue #11.

## Configurazione guidata

The guided setup (`#/benvenuto`, issue #21) takes the whole page, without the navigation, and walks through what the
Desk needs, one step at a time, with **Indietro**, **Continua**, **Salta** on the optional steps and **Configura a
mano** (Configurazione, for this visit) on every step. Each Continua saves what was entered at once, as
Configurazione does, with its Registro event; a skipped step is just data still missing.

1. **Benvenuto**: what the Desk is, what to keep at hand, FortiClient disconnected.
2. **Configurazione condivisa**: **Importa…** shows the file's values for confirmation; **Compila a mano** asks, in
   two parts, only what the two levels need: the 1st level gateway, group and user domain, then the 2nd level server
   and the URL of the PAC, each with where to find it (FortiClient, Ivanti Secure Access, Windows' proxy settings).
   The certificate pin is not asked here. Domains, networks and environment hosts come with an import or from
   Configurazione.
3. **Matricola**, 4. **PSK del 1° livello**.
5. **1° livello**: a free check first (the gateway's name resolves), and only then the OTP; 6. **2° livello**: a free
   check first (the server answers on 443 through the 1st level, and the Desk reads its certificate), then password
   and OTP, the password saved only once accepted. When no pin is saved, or the server's is another one, the step
   shows the server's pin and asks to confirm it before the OTP; confirmed, it becomes the configuration's pin. A
   failed check asks no OTP, so a typo costs no PingID code. A rejection (XAuth, password or OTP)
   stays on the step with **Riprova** and a new OTP. A level counts as checked while it is up with the data the
   configuration and the secrets hold now: going back and changing its data (gateway, PSK, password, matricola, …)
   makes it "da rifare", and Continua closes it (the 1st with the 2nd) and checks again.
7. **gcloud**, 8. **Kibana collaudo**, 9. **Kibana produzione**: can be skipped. The Kibana steps make a test call to
   Kibana's status, from the Desk itself, with the API key (collaudo) or the matricola and `PASSWORD_TIM`
   (produzione): a pass marks the secret's last use, a 401 its last rejection. As in the VM, the TIM hosts'
   certificates are not verified: their private CA ("TI Trust Technologies Private CA") is not sent by the servers
   nor in the Windows store, and Kibana collaudo's certificate does not carry its host name.
10. **Riepilogo**: ✓ or "saltato" for each step; **Vai al Collegamento** sets the "completed" mark
    (`personal.guided_setup_completed` in `config.json`) and leaves the levels up: the setup never closes them.

The page opens on it every time until the mark is set, and again, from the first step not done, whenever mandatory
data is missing (the shared level fields, the matricola, `PSK_1_LIVELLO`, `PASSWORD_2_LIVELLO`): for example after
a lost `tim-desk-secrets` volume. **Rifai la configurazione guidata** in Configurazione walks it again with the
values of now; levels already up with them count as checked. `GET /api/setup` says what is done and where to resume;
`POST /api/setup/{level1|level2}/check`, `…/login`, `/api/setup/kibana/{environment}` and `/api/setup/complete` are
its actions.

## Configurazione

The page's Configurazione section is where the Desk is set up by hand; on a first start the page opens on the
guided setup instead (see above).

- **Accesso**: the configuration, in `%LOCALAPPDATA%\tim-desk\config.json` on the host, written only by the page.
  The **shared configuration** (1st level gateway, group, user domain, domains and networks; 2nd level server,
  certificate pins, domains and networks; the URL of the corporate PAC; the hosts and the Kibana host of collaudo and
  produzione) is the same for every colleague;
  the **personal configuration** (matricola, Postman folders, chat folders, chat model) is yours. Mandatory: the 1st
  level gateway and group, the 2nd level server and at least one pin. Connetti needs the matricola too. **Esporta** downloads only the
  shared part, without secrets or personal data; **Importa…** replaces the shared part with such a file and leaves
  the personal part as it is.
- **Segreti**: the Desk secrets, in `secrets.json` of the volume `tim-desk-secrets` with the page key: one `0600`
  file, no application-level encryption, no backup. A secret has one value per environment (collaudo,
  produzione); the network secrets have one value, outside environments. Each shows its purpose, when it was set,
  last use and last rejection, with Cambia and Cancella; the mandatory ones not set are "da impostare":
  `PSK_1_LIVELLO` and `PASSWORD_2_LIVELLO` (network), `KIBANA_API_KEY` (collaudo), `PASSWORD_TIM` (produzione,
  with the matricola, for Kibana green); only the two network secrets reopen the guided setup when missing. Other
  secrets (client secrets, …) are added with a name and a purpose. The
  eye shows a value on the page and hides it again, without any event. Values come only from `8479`, behind the
  page key, never from `8480` or `8481`.

Every change to the configuration or to a secret is a Desk event in the Registro, with the names of what changed and
never the values. The prototype's `desk.env` is gone: its values are this configuration and these secrets.

## Tests

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
.\.venv\Scripts\python -m pytest
```
