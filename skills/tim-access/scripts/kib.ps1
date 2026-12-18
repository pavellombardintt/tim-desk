# Calls the Kibana API of collaudo through the agent lane of TIM Desk and returns {Status, ElapsedMs, Headers, Body}.
# -Es sends $Path to Elasticsearch through Kibana's console proxy (e.g. -Es -Method POST -Path 'fly*/_search').
# The Kibana host comes from the Desk's configuration; its credential is the Desk's business, never the script's.
param(
    [Parameter(Mandatory)][string]$Path,
    [string]$Method = 'GET',
    [string]$Body = $null,
    [switch]$Es
)
. (Join-Path $PSScriptRoot 'lane.ps1')
$kibana = "$((Get-DeskStatus).environments.collaudo.kibana)".Trim()
if (-not $kibana) {
    throw "tim-access: the TIM Desk configuration has no Kibana host for collaudo: ask the user to write it in Configurazione"
}
$base = if ($kibana -match '^[a-z]+://') { $kibana.TrimEnd('/') } else { "https://$kibana" }
if ($Es) {
    $url = "$base/api/console/proxy?path=$([Uri]::EscapeDataString($Path))&method=$Method"
    $Method = 'POST'
} else {
    $url = $base + $Path
}
$r = Invoke-DeskLane -Path "/$url" -Method $Method -Body $Body -Headers @{ 'kbn-xsrf' = 'true' }
# The Desk masks the answer: saved secrets come back as {{secret:NAME}}, values under client_secret, subject_token, ...
# (which Apigee logs in clear in body_req) as ***.
$r
