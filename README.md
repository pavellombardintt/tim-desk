# tim-desk: PROTOTYPE

Throwaway prototype for the question *"Can a podman container hold the two TIM VPNs and the gcloud login, and reach
evo Kibana through a guarded proxy, without the Hyper-V VM?"*. Not the real TIM Desk.

## Setup (once)

1. `%LOCALAPPDATA%\tim-desk\desk.env`:

   ```sh
   MATRICOLA=<matricola>
   VPN1_GATEWAY=INVPNv2.telecomitalia.it
   VPN1_GROUP=EXTPLANET
   VPN2_SERVER=10.32.159.236
   VPN2_SERVERCERT=pin-sha256:...   # pin of the Ivanti server certificate (TIM private CA)
   PAC_URL=http://tnavigation.telecomitalia.local:8080/tpac.pac   # corporate PAC: the user lane's exits
   GIT_HOSTS=https://gitlab.cbe.tim.it                            # git remotes that go through the user lane
   KUBE_FORWARDS=tim-desk-collaudo=8482:10.81.70.237:443          # <kube context>=<local port>:<GKE endpoint>:<port>
   DESK_DOMAINS=.telecomitalia.local,.telecomitalia.it,.tim.it,.timbusiness.it,console.cloud.google.com,apigee.google.com,.clients6.google.com
   ```

2. `.\set-psk.ps1`: the 1st-level PSK, typed without echo.
3. `.\build.ps1`.

## Run

```powershell
.\start.ps1                 # MTU 1500 on the podman machine, container on network tim-desk, agent lane on 127.0.0.1:8480, user lane on 8481
.\connect.ps1               # 1st level (strongSwan, OTP) then Ivanti (OTP; password saved after the first login)
.\connect.ps1 -Gcloud       # gcloud login through the TIM proxy (URL in the Windows browser + code)
curl.exe http://127.0.0.1:8480/status
curl.exe http://127.0.0.1:8480/https://kibana-apigee-cbe-coll.telecomitalia.local/api/status -H "Authorization: ApiKey ..."
```

Agent lane: `http://127.0.0.1:8480/<https URL>`, guarded by the rules of `evo-access/scripts/guard.ps1`
(`desk/guard.py`); `confirm` answers 403 for now. Session changes go to `%LOCALAPPDATA%\tim-desk\data\sessions.log`.

Inside the container: Google APIs go through `lelapomi.telecomitalia.local:8080` (gcloud `proxy/*`); kubectl talks
to the private GKE endpoint through Ivanti and must not use that proxy.

## User lane

`127.0.0.1:8481`, an HTTP proxy for git, Lens and the browser: `CONNECT` in TLS passthrough (plain `http://` too),
no authentication, all of the TIM network green included, no confirmations. The agent never uses it: that is a rule
of its instructions, not a lock. Each host leaves the Desk directly or through the corporate proxy, as the PAC
downloaded by `vpn1.sh` says (no PAC yet: direct); when the corporate proxy wants TIM credentials (most of the
internet but Google and Microsoft) the lane answers 502. One line per connection in
`%LOCALAPPDATA%\tim-desk\data\user-lane.log`.

```powershell
.\desk-clients.ps1              # git proxy for GIT_HOSTS, kube context per KUBE_FORWARDS, "TIM Desk" browser profiles
```

- kube: each `KUBE_FORWARDS` entry is a TCP forward from `127.0.0.1:<local port>` to the GKE endpoint, and a context
  with `tls-server-name` and the CA of the context that already talks to that endpoint directly. Credentials come from
  `kube-token.ps1`, an exec plugin that asks the Desk (`GET /kube/token`) for the gcloud token.
- Browsers: Start menu > TIM Desk, one profile per installed browser (Firefox, Edge, Chrome, Opera). A PAC
  (`%LOCALAPPDATA%\tim-desk\proxy.pac`; a `data:` URL in the Chromium shortcuts) sends `DESK_DOMAINS` and `10.*` to
  the Desk and the rest direct, so normal sites work with the Desk off; TIM sites then show a proxy error.
  Where Zscaler Client Connector locks Firefox to the system proxy (`zscaler.cfg` with
  `lockPref("network.proxy.type", 5)` in the Firefox folder), the Firefox profile ignores the PAC: use Edge.
