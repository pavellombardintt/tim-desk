# Sends one HTTP request through the agent lane of TIM Desk and returns {Status, ElapsedMs, Headers, Body}.
# -Form sends application/x-www-form-urlencoded; -Body sends raw text with -ContentType (default application/json).
# The Desk's guard decides; a refusal is an error, never retried.
param(
    [Parameter(Mandatory)][string]$Url,
    [string]$Method = 'GET',
    [hashtable]$Headers = @{},
    [hashtable]$Form = $null,
    [string]$Body = $null,
    [string]$ContentType = 'application/json'
)
if ($Form) {
    $Body = ($Form.GetEnumerator() | ForEach-Object {
        [Uri]::EscapeDataString([string]$_.Key) + '=' + [Uri]::EscapeDataString([string]$_.Value)
    }) -join '&'
    $ContentType = 'application/x-www-form-urlencoded'
}
. (Join-Path $PSScriptRoot 'lane.ps1')
Invoke-DeskLane -Path "/$Url" -Method $Method -Headers $Headers -Body $Body -ContentType $ContentType
