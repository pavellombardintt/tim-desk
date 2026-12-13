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
   ```

2. `.\set-psk.ps1`: the 1st-level PSK, typed without echo.
3. `.\build.ps1`.

## Run

```powershell
.\start.ps1                 # MTU 1500 on the podman machine, container on network tim-desk, proxy on 127.0.0.1:8480
.\connect.ps1               # 1st level (strongSwan, OTP) then Ivanti (OTP; password saved after the first login)
.\connect.ps1 -Gcloud       # gcloud login through the TIM proxy (URL in the Windows browser + code)
curl.exe http://127.0.0.1:8480/status
curl.exe http://127.0.0.1:8480/https://kibana-apigee-cbe-coll.telecomitalia.local/api/status -H "Authorization: ApiKey ..."
```

Agent lane: `http://127.0.0.1:8480/<https URL>`, guarded by the rules of `evo-access/scripts/guard.ps1`
(`desk/guard.py`); `confirm` answers 403 for now. Session changes go to `%LOCALAPPDATA%\tim-desk\data\sessions.log`.

Inside the container: Google APIs go through `lelapomi.telecomitalia.local:8080` (gcloud `proxy/*`); kubectl talks
to the private GKE endpoint through Ivanti and must not use that proxy.
