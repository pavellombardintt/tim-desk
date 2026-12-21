# TIM Desk

A podman container `tim-desk` that holds the 1st level, the 2nd level and the gcloud login, with local entry points on
`127.0.0.1` only:

| Port   | Listener    | Today                                         |
|--------|-------------|-----------------------------------------------|
| `8479` | page        | the page behind the page key (see below), with Collegamento, Conferme, Registro, Chiamate and Configurazione; `GET /healthz` without it: 200 as soon as the server is up, whatever the levels |
| `8480` | agent lane  | the coding agent's only way in: `/https://…` through the guard, `/status` (see Agent lane below) |
| `8481` | user lane   | the proxy for your own clients, `/kube/token`, `/kube/clusters` (see User lane below) |
| `8482`… | kube forwards | one TCP forward per Kubernetes cluster of the configuration, in order |

The spec is issue #2; terms follow [GLOSSARY.md](GLOSSARY.md). All access data (matricola, PSK, hosts, paths,
tokens) is Desk configuration, never code.

**Who answers for what.** TIM Desk limits the coding agent, not the user: its rules hold on the agent lane and in the
Desk chat, where the guard inside the container decides, and nowhere else. The page, the user lane and the kube
forwards are your own tools, with no guard: what you do there, and what an agent does there through your shell (the
user lane, `podman exec`), is your responsibility. See [ADR 0002](docs/adr/0002-the-desk-limits-the-agent-not-the-user.md)
and [ADR 0003](docs/adr/0003-the-agent-reads-kubernetes-never-writes.md).

## Layout

- `tim_desk/`: the Python (Starlette) application. `desk.py` builds the listeners over the levels supervisor, the TIM
  upstreams, the network and the clock; `__main__.py` serves them (the page and the agent lane with uvicorn, the user
  lane and its forwards as plain TCP) and, on SIGTERM or SIGINT, closes the listeners, logs
  off gcloud and the 2nd level, closes the 1st and exits 0, well within the container's 30 s `--stop-timeout`. In the
  container
  the listeners bind only the container's address on the podman network, never an address a level adds.
  - `page.py`: the page listener, its one-time links, the cookie and the `Origin` check, and the APIs of
    Collegamento and Configurazione; `static/index.html`: the
    page (look and layout of variant D of the base page prototype).
  - `connection.py`: the steps of Connetti and Scollega (see Collegamento below), over the levels supervisor.
  - `guided_setup.py`: the guided setup (see Configurazione guidata below): which steps are done, the free checks
    and the logins of the levels, the Kibana test call, the "completed" mark.
  - `levels.py`: the levels supervisor: the 1st level with strongSwan, the 2nd level with
    `openconnect --protocol=pulse`, the gcloud login, the free checks before an OTP, and what the user lane asks
    gcloud (the token, a cluster's endpoint and CA); one at a time, as `connection.py` and `user_lane.py` ask.
    `container/`: what it needs in the image (charon's configuration, the 2nd level's routing scripts, and
    `calls/`, the node runner of Chiamate with `postman-runtime` pinned in its `package-lock.json`).
  - `pac.py`: the corporate PAC, downloaded at Connetti and read with `pacparser`.
  - `agent_lane.py`: the agent lane (see Agent lane below); `guard.py`: the guard, the only place of the agent's
    rules, a pure decision on each request.
  - `user_lane.py`: the user lane and its kube forwards (see User lane below).
  - `host_clients.py`: Client sull'host: the jobs the page gives `host-helper.ps1` on the host.
  - `events.py`: what an open page is told as it happens (Registro rows, Collegamento changes, the levels' log
    lines), over `/api/stream`.
  - `levels_log.py`: Log dei programmi on Collegamento, a logging handler on `tim_desk.levels` that keeps its last
    lines, masked.
  - `page_key.py`: the page key in `secrets.json` of the `tim-desk-secrets` volume (`/var/lib/tim-desk`);
    `python -m tim_desk.page_key` prints it. `secrets_file.py` reads and writes that file (`0600`).
  - `desk_secrets.py`: the Desk secrets, in the same `secrets.json`: one value per environment, or one value for
    a network secret; the `{{secret:NAME}}` placeholders, the Kibana credential of each environment and the masks
    of everything that goes back to the agent or into the Registro.
  - `configuration.py`: the configuration in `config.json`, split into shared and personal (see below).
  - `activity.py`: the Activity (Registro on the page), in memory, in time order: Desk events, agent lane
    requests, user lane connections and the calls sent from Chiamate.
  - `calls.py`: Chiamate (see below): the current values of each Postman environment, the Desk secrets that fill
    its variables, the send through the user lane, the masks of the call history; `postman_files.py`: the Postman
    files of the configured folders and the imported ones, read at every look and written back with their own
    indentation, line ends and BOM; `call_history.py`: the call history (Cronologia), 30 days, in the volume;
    `runtime.py`: node with `container/calls/run.js` and `postman-runtime`, one process per send;
    `under_review.py`: the transaction under review in the page's header.
  - `transaction_path.py`: the transaction engine of the Transaction section (see below): the transaction path and
    Trova la transaction, from the Kibana of one environment.
  - `log.py`: the pino log lines and the request log of the page and the agent lane.
- `tests/`: `pytest` through the one seam: the listeners driven in-process (the user lane and its forwards on
  loopback ports, CONNECT being a tunnel), with a fake levels supervisor, fake upstream TIM hosts, a fake TCP network,
  Discover-shaped fake Kibanas on it for evo (7.17) and green (8.19), a fake postman-runtime (no JavaScript: it
  resolves the variables and sends through the user lane; a test plays the
  scripts) and a fake clock (`tests/conftest.py`). The real strongSwan, openconnect, gcloud and postman-runtime, and
  the host-side PowerShell, are checked by hand: [docs/manual-checks.md](docs/manual-checks.md).
- `scripts/prepare-machine.ps1`: gets the podman machine ready, for the build and for every start: exports the
  Zscaler root CA from the Windows store into `certs\` (ignored by git) if missing, starts the machine if needed,
  installs the CA in it (only when it changed), sets its `eth0` to MTU 1500 and creates the podman network
  `tim-desk` with MTU 1500 if missing.
- `scripts/build.ps1`: builds the image `tim-desk`, with the Zscaler root CA installed.
- `scripts/start-desk.ps1`: the wrapper that runs the Desk (from **Avvia TIM Desk** or the tool-dashboard);
  `scripts/stop-desk.ps1`: stops it cleanly; `scripts/watchdog.ps1`: stops the container when the wrapper dies;
  `scripts/pino.ps1`: the scripts' log lines.
- `scripts/open-desk.ps1`: opens the page in the page's browser, already unlocked (see below).
- `scripts/browser.ps1`: the page's browser, **Browser della pagina** in Configurazione › Personale: an App Paths
  name (`chrome.exe`, `msedge.exe`, `firefox.exe`) or the path of an `.exe`; empty, or not found, the Windows
  default browser. Read at each opening, by `open-desk.ps1` and `notifier.ps1`.
- `scripts/desk-clients.ps1`: sets up the host's clients; run by you (or by the page through `host-helper.ps1`),
  never by the agent. Without parameters it shows a checklist of the clients it can set up, each with what it does
  and "già configurato" when present; `-Clients menu,git,…` chooses without asking, `-List` prints the catalog as
  JSON. Running it again rewrites what is there.
  - `menu`: the Start menu folder **TIM Desk** with **Avvia TIM Desk**, **Arresta TIM Desk** and **Apri TIM Desk**.
  - `git`: `http.https://<GitLab>/.proxy = http://127.0.0.1:8481`, only for the configuration's GitLab host (a
    changed host replaces the old entry); every other remote is untouched.
  - `kube`: the user `tim-desk` with the exec plugin `scripts/kube-token.ps1` (which asks `/kube/token`), and per
    cluster of the configuration a context `tim-desk-<name>` (for example `tim-desk-collaudo`): server
    `https://127.0.0.1:<forward>`, `tls-server-name` and CA of the cluster, from `/kube/clusters`. Needs the Desk up
    with the gcloud login.
  - `browser-<name>`: one per Chromium browser found (Edge, Chrome): a TIM Desk profile, a separate Chromium instance
    with its own `--user-data-dir` under `%LOCALAPPDATA%\tim-desk\browsers\<name>` and `--proxy-pac-url=data:…`
    with a PAC that sends the 1st and 2nd level domains and `10.*` to the user lane and everything else direct, and
    the shortcut **TIM Desk - Edge** (or Chrome) in the Start menu. Chrome applies the PAC only to the process it
    starts, and the system proxy is Zscaler's: the everyday profiles, the Chrome policies and the system proxy are
    never touched. With the Desk off, TIM sites give a proxy error and the rest works. A domain added later needs
    the profile set up again.
  - `skills`: the agent's skills of `skills\` (today `tim-access`) copied into `~\.copilot\skills`, replacing the
    copies already there; a folder of the same name that is not a skill stops it. The other skills, `evo-access` (v1)
    included, are untouched.

  `-Remove` lists only what is set up on this PC (also what the prototype's version set, such as a Firefox
  profile), lets you tick what to remove and asks to confirm. The configuration, the logs and the
  `tim-desk-secrets` volume always stay. Close a TIM Desk profile before removing it.
- `scripts/host-helper.ps1`: the helper on the host, started by `start-desk.ps1` and ending with it: it takes the
  page's Client sull'host jobs from the Desk (`GET /host/work`, `POST /host/work/<id>`, with the page key as a Bearer
  token, read with `podman exec` and again after Rigenera) and runs `desk-clients.ps1` in its own console.
- `scripts/notifier.ps1`: the notifier on the host, started by `start-desk.ps1` and ending with it: a Windows toast
  for each confirmation the agent waits for (see Conferme below), with the page key read as `host-helper.ps1` does.
- `skills/tim-access/`: the agent's skill on top of the agent lane (see Agent lane below), installed by
  `desk-clients.ps1`.

## Build

```powershell
.\scripts\build.ps1
```

## Start and stop

Once, create the Start menu shortcuts (later, the page's Client sull'host does the rest):

```powershell
.\scripts\desk-clients.ps1 -Clients menu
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
2. if a container `tim-desk` is already running, exits 0 (from **Avvia TIM Desk**, after opening the page): a
   second `podman run --replace` would kill the running Desk;
3. creates the watchdog through WMI, outside the wrapper's process tree;
4. from **Avvia TIM Desk** only (`-Interactive`), starts `open-desk.ps1`, which waits for the Desk and opens the
   page, already unlocked; always starts `host-helper.ps1`, the helper on the host for Client sull'host, and
   `notifier.ps1`, the toasts of the confirmations;
5. runs `podman run --rm --init --replace --name tim-desk --label tim-desk.session=<guid> --stop-timeout 30` in the
   foreground, with `NET_ADMIN` and `/dev/net/tun` for the levels, the three ports and one port per Kubernetes
   cluster of `config.json` (from `8482`) published on `127.0.0.1`, the
   volume `tim-desk-secrets` on `/var/lib/tim-desk`, `%LOCALAPPDATA%\tim-desk` (created if missing) on `/config`,
   and each **Cartella Postman** of `config.json` that exists, read-write, on `/host/<drive>/<path>`
   (`C:\a\b` on `/host/c/a/b`); a folder added later needs a restart.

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

**Avvia** runs `start-desk.ps1`, which does not open the page: **Apri** does. **Arresta** and **Riavvia** run the `stopCommand`, `stop-desk.ps1`; the wrapper
exits 0, so the ports are free when Riavvia starts it again. If the wrapper does not exit within 15 s, the dashboard
kills its process tree. **Apri** runs the `openCommand`, `open-desk.ps1 -Print`, which hands the dashboard a
one-time link; the dashboard opens it in a new tab of the browser where you clicked Apri (Chrome, Edge, Firefox),
and keeps it out of its log. Without the `openCommand` the dashboard would open the bare URL, which has no page key.

## Logs

Everything the Desk and its scripts write is one pino JSON line per event (`level`, `time`, `pid`, `hostname`,
`name`, `msg`), the format TIM Release Desk and the ticket board write and the tool-dashboard formats. `name` says
who wrote it: `desk` (the application in the container), `wrapper`, `machine`, `open-desk`, `stop-desk`,
`host-helper`, `notifier`, `watchdog <session>`. Each request to the page and the agent lane is an `incoming request` and a
`request completed` line sharing a `reqId`, with `listener` set to `page` or `agent lane`; the dashboard hides its own
checks of `/healthz`. Each user lane connection, forwards included, is one `user lane connection` line with
`client`, `target`, `outcome`, `bytesOut`, `bytesIn` and `duration`. Only podman's own messages, if any, stay plain
text.

## The page and its key

The page and all its APIs answer only to a browser holding the cookie of the **page key**; anything else gets only
"Questo browser non ha la chiave della pagina: apri TIM Desk dal menu Start (TIM Desk > Apri TIM Desk) o con Apri
nella tool-dashboard". The key is one value in `secrets.json` of the volume
`tim-desk-secrets`, created at the first start; on the host only the Desk's own processes hold it, in memory, read
with `podman exec tim-desk /opt/desk/bin/python -m tim_desk.page_key`.

- A browser gets the cookie (`HttpOnly`, `SameSite=Strict`, valid until Rigenera, across Desk restarts) only from a
  one-time link `http://127.0.0.1:8479/login?code=…`, valid 60 s and used once. `open-desk.ps1` asks the Desk for
  one with the page key (`GET /login/link`, `Authorization: Bearer <key>`) and opens it in the page's browser
  (`-Browser` names another one, `-Print` only writes the link). The wrapper runs it at every start, **Apri** in the
  tool-dashboard (with `-Print`: the link opens in the browser where you clicked) and the **Apri TIM Desk**
  shortcut whenever you want a new tab, without restarting the Desk. A toast's click asks for a link that leads to
  its confirmation (`GET /login/link?to=conferme/<id>`). The cookie belongs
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
you. **Scollega tutto** logs off gcloud and the 2nd level, then closes the 1st, and leaves the Desk running.
**Scollega** on one step that is up closes only that step and what cannot stay up without it: the 1st level takes the
2nd with it, and gcloud stays logged in ("in attesa del … livello") until its own Scollega. The gcloud logout revokes
the login at Google; with the 1st level down Google cannot be reached, and the credentials are deleted only in the
Desk, as the Registro says. Each Scollega asks first, saying what it takes to come back. Levels up and down,
rejections, the gcloud logout and the killed session are Desk events in the Registro. On SIGTERM (Arresta) the Desk
does the same as Scollega tutto before exiting. The page says "2° livello"; Ivanti appears only in technical details
and events.

Under the levels, **Log dei programmi** shows the lines of strongSwan (`swanctl:`), openconnect and gcloud as they
come (the last 500, masked like the Registro, from `levels_log.py`): it opens by itself when a step fails, since the
error on top keeps only the last line. strongSwan installs the 1st level's route with MTU 1300 and MSS 1260
(`container/charon-desk.conf`): with full-size packets the ESP fragments get lost on the way, and the 2nd level stops
at "SSL connection failure: The operation timed out".

Drops and Ricollega of the 1st and 2nd level come with issue #11. The gcloud login is checked every 5 minutes (and at
each agent-lane `/status` and kubectl token): when Google refuses its refresh the light turns yellow, "scaduto", and
**Ricollega** asks a new Google link and code, as Connetti does, leaving the levels up.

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
10. **Client**: can be skipped. The GitLab host and the Kubernetes clusters (see Configurazione), then **Client
    sull'host** (see below) to set up git, kube, the browser profiles and the Start menu on this PC; it saves the
    step's fields first. It also says how to point Postman at the user lane. Done once either field is set.
11. **Riepilogo**: ✓ or "saltato" for each step; **Vai al Collegamento** sets the "completed" mark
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
  produzione, which the guard of the agent lane reads (see Agent lane below); the **Client** group: the GitLab host
  and the Kubernetes clusters, one per line as
  `name=project/location/cluster`, the values of `gcloud container clusters get-credentials`) is the same for every
  colleague. A level's **domains** are the names reachable only with that level up (a name, or `.domain` for every
  name under it; an address pasted whole keeps only its name), its **networks** the address ranges of hosts called by
  address: the TIM Desk browser profiles send the domains to the user lane, and the user lane answers 503 at once
  for both while the level is down;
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
  secrets (client secrets, …) are added with a name and a purpose, or with **Importa da Postman**: the page reads
  collection and environment files (Postman v2.1) in the browser, lists the secret fields it finds (by key, as
  `client_secret` or `Token Exchange Secret`, outside Postman variables) with the value hidden, and saves the ticked
  ones with the name and environment chosen; the files are neither sent nor kept. The agent uses a secret as
  `{{secret:NAME}}` (see Agent lane below). The
  eye shows a value on the page and hides it again, without any event. Values come only from `8479`, behind the
  page key, never from `8480` or `8481`.
- **Client sull'host**: what `desk-clients.ps1` sets up on this PC (Start menu, git, kube, TIM Desk browser
  profiles), with its state; tick and **Configura** or **Rimuovi…** (with a confirmation). The Desk in its container
  cannot touch the host: `host-helper.ps1`, started with the Desk by the wrapper, runs the script and the page shows
  its messages. Each setup or removal is a Desk event in the Registro. Without the helper (the Desk started some
  other way) the page says so; the script still works from PowerShell.

Every change to the configuration or to a secret is a Desk event in the Registro, with the names of what changed and
never the values. The prototype's `desk.env` is gone: its values are this configuration and these secrets.

## Agent lane

`127.0.0.1:8480`, the coding agent's only way into the TIM network. Every request passes the **guard**
(`tim_desk/guard.py`), the only place where the agent's rules live.

- `/https://host/path?query` sends the request, as the agent wrote it (method, headers, body), to that host, once the
  guard allows it and the level the host needs is up; the answer comes back as the host gave it, no redirects
  followed. It leaves as the user lane's requests do: the corporate PAC's exits in order, `DIRECT` as the last.
- `GET /status`: the container, the 1st level, the 2nd level and the gcloud login (state, since when, address or
  account; gcloud is asked for a token, so an expired login shows as `expired` with gcloud's error and updates the
  page), and the hosts and Kibana host of collaudo and produzione.
- The guard, in order: a loopback or container destination (`localhost`, `127.*` in any spelling, `::1`, `0.0.0.0`,
  `host.containers.internal`, the container's own name and addresses) is denied on any port, before any other rule;
  only `https://` passes; a host of
  **produzione** (its hosts or its Kibana) needs a confirmation, reads included; on the **Kibana of produzione** the
  reads are only the Discover APIs (`/internal/search/…`, `/internal/bsearch`,
  `/internal/data_views/_fields_for_wildcard`, `/internal/index-pattern-management/resolve_index/…`, also under
  `/s/<space>`, as `GET` or `POST`), anything else there counts as a write: the confirmation says which; on the
  **Kibana of collaudo**, reads
  pass (`GET`/`HEAD`, and through `/api/console/proxy` Elasticsearch `GET`/`HEAD` and `_search`, `_msearch`,
  `_count`, `_field_caps` as the last segment of the path, also as `POST`) and writes need a confirmation; the
  **hosts of collaudo** pass on their path prefix, another path on them (or one with `..`, `..;`, `%2e`, `%2f`,
  `%3b`, `\`) is denied; any other host is denied. The
  **Host** field of an environment takes one host per line: a name, `*` for any part of one label
  (`wf-*-evo.esempio.it`), `.esempio.it` for every name under it, then optionally the allowed path prefix
  (`api.esempio.it/cbe/wf/`); with no prefix every path passes.
- **Confirmations**: a request the guard holds stays open while it waits for the user's answer in the page's
  **Conferme** section, the only place with Sì and No: **Sì** sends it (`confirmed`, with the host's real answer),
  **No** refuses it (`refused`), 2 minutes with no answer refuse it (`expired`); an agent that hangs up first
  withdraws it. A level down is checked before asking (`offline` at once) and again after Sì: a Sì given while the
  level is down ends as `offline`. Secrets and the Kibana credential are checked before asking too, so a request
  that cannot leave is never put to the user.
- A host of a level that is down (by the levels' domains and networks, as on the user lane) is refused at once with
  `offline` and "2° livello giù: chiedi all'utente di ricollegarsi" (or 1°).
- Every answer carries `X-Desk-Verdict` (`allow`, `confirmed`, `deny`, `refused`, `expired`, `offline`); the Desk's
  refusals are `403` with `{verdict, reason}`. A host the Desk could not reach on any exit is a `502` with
  `X-Desk-Unreachable: 1`. Only the agent's scripts and tools use the lane: a request with an `Origin` header, or
  with a `Host` other than `127.0.0.1`, `localhost` or `[::1]` (a web page, also through DNS rebinding), is denied.
- One Registro row per request (method, URL, verdict, status, duration, the guard's rule, and the reason of a
  refusal or of a host not reached), never bodies,
  under the **corsia agente** filter, on by default.
- **Secrets**: the agent writes `{{secret:NAME}}` where a secret goes, in the URL, a header or the body (also
  percent-encoded, `%7B%7Bsecret%3ANAME%7D%7D`, as a form body carries it); once the guard and the level pass, the
  Desk fills in the value of the destination host's environment (by its hosts or its Kibana host), percent-encoded in
  the URL and wherever the placeholder was. A host in no environment, or a secret with no value in that environment
  (a network secret has none), is `deny` with the reason, and a Desk event "segnaposto … senza valore". The use is
  the secret's "ultimo uso". A placeholder to a Kibana host is `deny`: a search script could give the value back
  changed, past the masks, and Kibana's own secret comes from the Desk anyway.
- **Kibana credential**: a request to the Kibana host of an environment carries that environment's credential,
  `ApiKey <KIBANA_API_KEY>` on collaudo, `Basic` of the matricola and `PASSWORD_TIM` on produzione; an
  `Authorization` the agent sent is replaced and a Desk event says so. Without the credential the request is `deny`
  with the reason. A `401` from Kibana is the secret's "ultimo rifiuto", any other answer its "ultimo uso".
- **Masks**: everything that leaves towards the agent (bodies and headers of every answer) and every Registro row
  goes through the masks: any value of a saved secret, in any environment and network secrets included, as it is,
  percent-encoded (either case of hex) or inside a JSON string, becomes `{{secret:NAME}}`; a value under `client_secret`,
  `subject_token`, `access_token`, `refresh_token`, `id_token`, `password`, `consumerSecret` or `assertion` (in
  any JSON shape, escaped or not, or in a form body or query) becomes `***`, as v1's `kib.ps1` did. Tokens in the
  services' answers are masked too, so the agent cannot chain a login of several steps: until login sequences come,
  the user runs them.

The skill **`tim-access`** (`skills/tim-access`, installed by `desk-clients.ps1` › `skills`) gives the agent
`http.ps1`, `kib.ps1` and `status.ps1` with the names, parameters and outputs of the `evo-access` (v1) scripts,
talking HTTP to `8480` only, with one error per verdict and no retries, and `postman.ps1`, which reads a Postman
export on the host (the **Cartelle Postman** of the configuration, or `-Folder`) with no network and secrets masked;
its `SKILL.md` states the agent's rules. The v1 skill is untouched.

## Conferme

The page's Conferme section, with the number of requests waiting next to it in the navigation.

- Each request waiting shows a readable sentence ("L'agente vuole scrivere su Kibana collaudo"), the technical line
  (method and URL as the agent sent them), **Sì** and **No**, **dettagli** on request and a 2-minute bar going from
  green to red. Every other section shows only a notice (one request: its sentence, technical line and expiry;
  several: "N richieste dell'agente aspettano la tua conferma" and the first expiry) with **Vai alle conferme**:
  nothing is answered outside Conferme.
- **Decise**: the closed ones, newest first, as rows that open on when they were asked and how they closed (Sì, No,
  scaduta senza risposta, ritirata dall'agente), the outcome for the agent (verdict, status, reason) and the whole
  request: method, URL, headers (those sent on; `Authorization` and `Cookie` as their scheme and `***`), the guard's
  rule and reason, the body (up to 64 KB) and the caller (its `User-Agent`), all through the masks. The Desk keeps
  the last 200, until it stops.
- `#/conferme/<id>` opens on one confirmation; on one already closed the page says so, on one the Desk does not know
  (from before a restart) too.
- **Toasts**: `notifier.ps1` on the host raises a Windows toast under "TIM Desk" for each request waiting ("L'agente
  aspetta la tua conferma", the sentence, the technical line), even with the page hidden or the browser closed. It
  expires with the confirmation after 2 minutes and goes away as soon as it is resolved, or when the Desk stops. A
  click, on the popup or later in the notification centre, comes back to the notifier (no other process, no
  window), which asks the Desk for a one-time link to that confirmation (`GET /login/link?to=conferme/<id>`) and opens
  it in the page's browser, even with the browser closed. The AUMID "TIM Desk" is registered in
  `HKCU\Software\Classes\AppUserModelId` by the notifier at its start. Nothing leaves the PC.
- `GET /api/confirmations` gives `{now, pending, decided}`, `GET /api/confirmations/<id>` one of them,
  `POST /api/confirmations/<id>` with `{"answer": "yes" | "no"}` answers it (`409` with the confirmation when it is
  closed already). The page's stream carries `pending`, `resolved` and `settled` (the agent got its answer), each with
  the whole confirmation. The notifier's stream, `GET /host/events` with the page key as a Bearer token, carries only
  `pending` and `resolved`, with `{id, sentence, technical, expires_in, closed}`: first one `pending` for each
  confirmation already waiting, then each change; it ends after Rigenera.

## User lane

`127.0.0.1:8481`, for your own clients: git, kubectl and Lens, the TIM Desk browser profiles, Postman. No
authentication, no guard, no confirmations: the agent stays off it by a rule of its skill, which the Desk cannot
enforce (see Who answers for what, at the top).

- `CONNECT host:port` goes through in TLS passthrough (the Desk never sees paths or bodies); plain `http://` too.
  Each host leaves the container directly or through a corporate proxy, as the corporate PAC says (read in Latin-1,
  with `myIpAddress()` the 1st level's address): its exits in order until one answers, `DIRECT` as the last. With
  the 1st level down the PAC is not used.
- A `407` from a corporate proxy becomes a `502` that says the proxy wants TIM credentials the Desk does not send:
  never a login dialog.
- A host of a level that is down, by the domains and networks of that level in the shared configuration (a network
  matches an address only, not a name), gets an immediate `503` "TIM Desk: 2° livello giù" (or 1°). Everything else,
  internet included, is unaffected.
- `GET /kube/token`: an `ExecCredential` (`client.authentication.k8s.io/v1`) with the gcloud token, from
  `gcloud config config-helper`; `503` without the gcloud login. `GET /kube/clusters`: for each configured cluster,
  its forward port, endpoint and CA, from `gcloud container clusters describe` (asked once per Desk run).
- The kube forwards: one TCP listener per cluster of the configuration at the Desk's start, from `8482` in order,
  to the cluster's endpoint on 443. kubectl and Lens talk TLS to the cluster through it, shell and port-forward
  included. A cluster added later needs a restart of the Desk.
- One Registro row per connection (client from the User-Agent, `host:porta`, outcome, bytes in and out, duration)
  under the **corsia utente** filter, off by default.

**Postman** on the host: Settings › Proxy › *Use custom proxy configuration*, HTTP and HTTPS, server `127.0.0.1`,
port `8481`, no authentication; Settings › General › *SSL certificate verification* off (the TIM CA is private).
All of Postman's traffic then goes through the Desk: internet hosts leave as the PAC says, so they keep working, but
with the Desk off Postman reaches nothing until you turn the proxy off.

## Chiamate

The page's Chiamate section: the calls you prepare and send to TIM services, as in Postman, from the collections in
your folders. **Invia** is your own action: the call leaves through the user lane, with no guard and no
confirmations, green included.

- **Files**: collections and Postman environments (Postman v2.1 JSON) are read from the **Cartelle Postman** of the
  personal configuration (every `*.json` below them) and from the files imported with **Importa…**, kept by the Desk
  in `%LOCALAPPDATA%\tim-desk\collections`. They are read again at every look, and an open page reloads the tree
  when one changes on disk. **Salva** writes the edited call back into its own file, with the file's indentation,
  line ends and BOM, and what the editor does not show (descriptions, other auth types, form files) as it was: a
  repository like `wf-configs` gets a diff of the changed lines only. A call moved in the file meanwhile is not
  overwritten (`409`). A configured folder the Desk does not see (added after the start) is listed as such.
- **Editor**: method, URL, query parameters (as Postman's Params: the unticked ones stay listed and in the file, without leaving), headers, body (none, JSON, text, form urlencoded, form-data), auth (inherited,
  none, Bearer). The URL as the Desk resolves it shows under it, with a red **produzione** badge when the destination
  host is a host of produzione in the configuration.
- **Scripts**: the collection's, folders' and call's pre-request and test scripts run with `postman-runtime` in the
  container (`container/calls/run.js`, node), as in Postman: the `wf-configs` collection works unchanged. The
  request leaves through the user lane (`CONNECT` for `https://`), certificates not verified as on the agent lane.
- **Variables**: the Postman environment chosen at the top gives the variables; its **current values** (what the
  scripts write in `pm.environment`, as login tokens, or what you set in **Valori correnti**) are kept by the Desk,
  in `secrets.json` of the volume, never in the files. **Azzera i valori correnti** goes back to the files' values.
- **Desk secrets**: a Desk secret with the same name as a variable (as it is, or as **Importa da Postman** names it:
  `Mailbot Client Secret` is `MAILBOT_CLIENT_SECRET`), with a value in the environment of the destination host, fills
  that variable at the send, empty or not; a host in no environment gets none. It is the secret's "ultimo uso".
- **Transaction under review**: the transaction id that actually left (the `transactionid` header, any case, also
  `transaction-id` or `x-transaction-id`) becomes the transaction under review, shown in the header of every section
  with its environment; a call without one leaves it as it was (`GET /api/transaction`, the `transaction` event of
  the stream).
- **Cronologia**: every send, kept 30 days in the volume (`cronologia/`, one `0600` file each): what left (method,
  URL, headers, body), the response (status, headers, body up to 1 MB), duration, the scripts' console, the variables
  they changed and the ones Desk secrets filled. Filters by transaction id, path and status (`200`, `4xx`, `errore`);
  **Riapri nell'editor** and **Salva nella collection**. It shows through the masks: Desk secrets by value as
  `{{secret:NAME}}`, sensitive keys as `***`, `Authorization`, `Cookie` and API key headers as their scheme and
  `***`, and the values of the secret variables of the send (by Postman type `secret` or by name, as
  `Subject Token`) as `{{their name}}`; the eye shows the send as it was, on the page only.
- **Registro**: each send is a row under the **chiamate** filter (method, URL, status, duration, transaction id),
  linking to its Cronologia entry; never bodies.

## Transaction

The page's Transaction section: the **transaction path** of the transaction under review, the records it left in
Kibana (API gateway, BFFs, provider calls and their attempts), to see where it went wrong. The search is your own
action: it leaves through the user lane, with no guard and no confirmations, green included, with the Desk secret
Kibana takes in that environment (`KIBANA_API_KEY` on collaudo, the matricola and `PASSWORD_TIM` on produzione; a
`401` marks the secret's "ultimo rifiuto").

- **Engine** (`transaction_path.py`): one query shape for both environments, Discover's search API
  (`POST /internal/search/es`, as Kibana 7.17 on evo and 8.19 on green both take it) with `match_phrase` on
  `Evento.transaction_id`. The rules are in code: the gateway's and the containers' indices of each environment
  (evo: `fly.channel.application.business.json-*` and `fly.channel.business.application-*`; green: the data
  streams `fly.channel.business.application.json` and `fly.channel.business.application`), the fields read, the
  record order of `log-search.md` §3 (in `wf-docs`) and the first bad record. Each environment adds only its Kibana
  (Configurazione) and its Desk secret. It assumes the `wf-*` BFFs write JSON logs on evo as on green: no fallback on
  pod logs.
- **Path**: grouped by inbound exchange (the gateway, each BFF with its provider calls, one row per attempt, and its
  own lines, a second BFF, a `bu-*` provider's lines); each row has time, who calls whom, status, `error_code` and
  time taken. The first bad record (an error status, an error code other than `…_OK`, an `ERROR` line) is
  highlighted. A BFF the gateway passed the call to that left no rows shows "nessuna riga di wf-X in Kibana"; a
  gateway refusal (`GW…`) says so.
- **Record**: a click on a row opens the fields of its records (bodies, headers and the whole line left out,
  `session_jwt` as `***`); **Mostra i corpi** opens one record's bodies, in clear, and its headers with
  `Authorization`, `Cookie`, `sessionjwt`, API keys and passwords masked by name.
- **Trova la transaction**: the gateway's calls on a proxy and with a text of their URL (for example the line),
  within ± 5, 15, 30 or 60 minutes of a time (now, if empty), with time, proxy and status; **Scegli** makes one the
  transaction under review. Kibana matches whole words in order (`consistency-v2-mobile`, `lines/888`, a full line
  number), not a part of one.
- **Environment and window**: Collaudo / Produzione (red badge), set from the call when the transaction comes from
  one, never both at once. The window is ± 5 minutes around the transaction's time when known (a call's, a found
  one's), else the last 24 hours, 7 or 30 days; with nothing found the section offers the next one.
- **After a send** from Chiamate the section reloads every 5 s for 1 minute ("in arrivo"), then **Aggiorna**.
- **Links**: "Chiamate di questa transaction" opens the Cronologia entries with the same transaction id; **Copia
  riepilogo** copies the path as text, without bodies, for a ticket.
- **API** (page key): `GET /api/transaction/path?environment=&id=&window=around|24h|7d|30d[&at=]`,
  `GET /api/transaction/find?environment=&proxy=&url=&at=&minutes=`, `GET /api/transaction/record?environment=&key=`,
  `GET /api/transaction/record/bodies?environment=&key=`, `PUT /api/transaction` (`{id, environment, at}`).

## Tests

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
.\.venv\Scripts\python -m pytest
```
