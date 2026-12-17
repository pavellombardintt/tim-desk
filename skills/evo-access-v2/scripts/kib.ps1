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
    throw "evo-access-v2: nella configurazione di TIM Desk non c'è l'host di Kibana collaudo: chiedi all'utente di scriverlo in Configurazione"
}
$base = if ($kibana -match '^[a-z]+://') { $kibana.TrimEnd('/') } else { "https://$kibana" }
if ($Es) {
    $url = "$base/api/console/proxy?path=$([Uri]::EscapeDataString($Path))&method=$Method"
    $Method = 'POST'
} else {
    $url = $base + $Path
}
$r = Invoke-DeskLane -Path "/$url" -Method $Method -Body $Body -Headers @{ 'kbn-xsrf' = 'true' }
# logged requests carry secrets in clear (Apigee logs client_secret / subject_token in body_req): mask them in any
# JSON shape, escaped or not, and in form bodies
$r.Body = $r.Body -replace '(?i)((client_secret|subject_token|access_token|refresh_token|id_token|password|consumerSecret|assertion)(\\*"\s*:\s*\\*"|=))[^"\\&\s]+', '$1***'
$r
