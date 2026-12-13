# PROTOTYPE: run in your own terminal. Brings up the 1st level, then Ivanti, then (optionally) the gcloud login.
# Every OTP and the Ivanti password are typed here, by you.
param([switch]$Vpn1, [switch]$Vpn2, [switch]$Gcloud)
if (-not ($Vpn1 -or $Vpn2 -or $Gcloud)) { $Vpn1 = $Vpn2 = $true }
if ($Vpn1) {
    Write-Host '1° livello: scrivi l''OTP PingID quando lo chiede.' -ForegroundColor Cyan
    podman exec -it tim-desk /desk/vpn1.sh
}
if ($Vpn2) {
    Write-Host '2° livello: OTP PingID (la password Ivanti la chiede solo la prima volta o se viene rifiutata).' -ForegroundColor Cyan
    podman exec -it tim-desk /desk/vpn2.sh
}
if ($Gcloud) {
    # Google APIs go through the TIM proxy of the PAC (tnavigation.telecomitalia.local/tpac.pac); the GKE API is a
    # private endpoint reached through Ivanti, never through the proxy. The login's code exchange ignores gcloud's
    # proxy/* settings and reads only the environment.
    $px = 'lelapomi.telecomitalia.local'
    podman exec tim-desk sh -c "gcloud config set proxy/type http && gcloud config set proxy/address $px && gcloud config set proxy/port 8080" 2>$null | Out-Null
    podman exec -it -e HTTPS_PROXY=http://${px}:8080 -e HTTP_PROXY=http://${px}:8080 `
        tim-desk gcloud auth login --no-launch-browser
}
