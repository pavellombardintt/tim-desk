# Gets the podman machine ready for TIM Desk; run by build.ps1 and start-desk.ps1. Exports the Zscaler root CA from
# the Windows store into certs\ if missing, starts the machine if needed, then sets what a machine restart or a
# recreated machine loses: the Zscaler root CA (the machine pulls through Zscaler) and MTU 1500 on eth0 (it comes
# up at 1280, and the 1st level's first IKE packet, ~1330 bytes, gets fragmented and lost).
param([string]$Podman = (Get-Command podman.exe).Source)
# Not 'Stop': in Windows PowerShell 5.1 a line of a native command's stderr could become a terminating error.
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'pino.ps1')
function Say($m, $level = 'info') { Write-Pino -Name machine -Msg $m -Level $level }

$ca = Join-Path (Split-Path $PSScriptRoot) 'certs\zscaler-root-ca.crt'
if (-not (Test-Path $ca)) {
    $cert = Get-ChildItem Cert:\LocalMachine\Root | Where-Object { $_.Subject -match 'CN=Zscaler Root CA' } | Select-Object -First 1
    if (-not $cert) { Say 'Zscaler Root CA not found in LocalMachine\Root' 'error'; exit 1 }
    New-Item -ItemType Directory -Force (Split-Path $ca) | Out-Null
    $pem = "-----BEGIN CERTIFICATE-----`n" + [Convert]::ToBase64String($cert.RawData, 'InsertLineBreaks') + "`n-----END CERTIFICATE-----`n"
    [IO.File]::WriteAllText($ca, $pem.Replace("`r`n", "`n"))
}

$state = & $Podman machine inspect --format '{{.State}}'
if ($state -ne 'running') {
    Say "podman machine is '$state', starting it"
    $watch = [Diagnostics.Stopwatch]::StartNew()
    foreach ($line in (& $Podman machine start --no-info)) { if ("$line".Trim()) { Say "$line" } }
    Say "machine started in $([int]$watch.Elapsed.TotalSeconds) s"
}

$anchor = '/etc/pki/ca-trust/source/anchors/zscaler-root-ca.pem'
$said = [IO.File]::ReadAllText($ca) | & $Podman machine ssh "tr -d '\r' > /tmp/tim-desk-ca.pem; cmp -s /tmp/tim-desk-ca.pem $anchor || { sudo cp /tmp/tim-desk-ca.pem $anchor && sudo update-ca-trust && echo 'Zscaler root CA installed'; }; rm -f /tmp/tim-desk-ca.pem; sudo ip link set eth0 mtu 1500"
foreach ($line in $said) { if ("$line".Trim()) { Say "$line" } }
& $Podman network exists tim-desk
if ($LASTEXITCODE -ne 0) { & $Podman network create --opt mtu=1500 tim-desk | Out-Null }
exit 0
