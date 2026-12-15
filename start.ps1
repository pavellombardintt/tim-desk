# PROTOTYPE: starts the tim-desk container in the background (the real start goes through the tool-dashboard).
# Configuration and secrets live in %LOCALAPPDATA%\tim-desk, outside git: desk.env, vpn1.psk, data\sessions.log.
$ErrorActionPreference = 'Stop'
$cfg = Join-Path $env:LOCALAPPDATA 'tim-desk'
if (-not (Test-Path "$cfg\desk.env")) { throw "missing $cfg\desk.env (see README.md)" }
New-Item -ItemType Directory -Force "$cfg\data" | Out-Null
# the podman machine's eth0 comes up at MTU 1280: the 1st level's first IKE packet (~1330 bytes) gets fragmented
# and lost. 1500 on the machine (reset at every machine restart) and on a dedicated network.
podman machine ssh 'sudo ip link set eth0 mtu 1500' | Out-Null
if (-not (podman network ls --format '{{.Name}}' | Select-String -SimpleMatch -Pattern 'tim-desk' -Quiet)) {
    podman network create --opt mtu=1500 tim-desk | Out-Null
}
podman rm -f tim-desk 2>$null | Out-Null
# user lane on 8481, plus one local port per KUBE_FORWARDS entry (<context>=<local port>:<host>:<port>)
$ports = @('-p', '127.0.0.1:8480:8480', '-p', '127.0.0.1:8481:8481')
$fw = (Get-Content "$cfg\desk.env" | Where-Object { $_ -match '^KUBE_FORWARDS=' }) -replace '^KUBE_FORWARDS=', '' -replace '"', ''
foreach ($item in ($fw -split ',' | Where-Object { $_ })) {
    $local = ($item -split '=', 2)[1].Split(':')[0]
    $ports += '-p', "127.0.0.1:${local}:${local}"
}
podman run -d --name tim-desk --init --network tim-desk `
    --cap-add NET_ADMIN --device /dev/net/tun `
    @ports `
    -v "${cfg}:/config:ro" -v "${cfg}\data:/data" -v tim-desk-gcloud:/root/.config/gcloud `
    tim-desk
