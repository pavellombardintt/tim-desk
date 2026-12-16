# Started by start-desk.ps1 outside its process tree: waits for the wrapper to die, then stops its container.
param([int]$ParentPid, [string]$Session, [int]$StopTimeout, [string]$Podman, [string]$Log)
New-Item -ItemType Directory -Force (Split-Path $Log) | Out-Null
. (Join-Path $PSScriptRoot 'pino.ps1')
function Say($m) { Write-Pino -Name "watchdog $Session" -Msg $m -Path $Log }

Say "watching wrapper pid $ParentPid"
try { Wait-Process -Id $ParentPid -ErrorAction Stop } catch {}
# By label, not by name: the name may already belong to a newer run started with --replace.
$ids = & $Podman ps -q --filter "label=tim-desk.session=$Session"
if (-not $ids) { Say 'wrapper gone, no container left'; exit 0 }
Say "wrapper gone, stopping $ids"
$out = & $Podman stop -t $StopTimeout $ids 2>&1
Say "podman stop ($LASTEXITCODE): $out"
