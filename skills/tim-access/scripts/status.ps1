# What TIM Desk says through the agent lane: the container, the 1st and 2nd level, the gcloud login, and the hosts of
# collaudo and produzione the guard knows. Read only.
. (Join-Path $PSScriptRoot 'lane.ps1')
$s = Get-DeskStatus

function Since($level) {
    if (-not $level.since) { return '' }
    $min = [int][Math]::Floor(([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - [double]$level.since) / 60)
    if ($min -ge 60) { " for $([int][Math]::Floor($min / 60)) h $($min % 60) min" } else { " for $min min" }
}

'TIM Desk: up (agent lane 127.0.0.1:8480)'
foreach ($l in @(@('level1', '1st level'), @('level2', '2nd level'))) {
    $level = $s.($l[0])
    if ($level.state -eq 'up') {
        "$($l[1]): up$(Since $level)$(if ($level.address) { " ($($level.address))" })"
    } else {
        "$($l[1]): $($level.state) - ask the user to bring it up again (TIM Desk > Collegamento > Ricollega)"
    }
}
if ($s.gcloud.state -eq 'up') {
    'gcloud: login valid'
    "gcloud account: $($s.gcloud.account)"
} elseif ($s.gcloud.state -eq 'expired') {
    "gcloud: login EXPIRED ($($s.gcloud.error)) - ask the user to log in to gcloud again (TIM Desk > Collegamento)"
} else {
    'gcloud: not logged in - ask the user to log in to gcloud (TIM Desk > Collegamento)'
}
foreach ($e in 'collaudo', 'produzione') {
    $hosts = @($s.environments.$e.hosts)
    $kibana = $s.environments.$e.kibana
    "$e hosts: $(if ($hosts) { $hosts -join ', ' } else { 'none' })"
    "$e Kibana: $(if ($kibana) { $kibana } else { 'none' })"
}
