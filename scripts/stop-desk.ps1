# Stops TIM Desk cleanly: the "Arresta TIM Desk" Start menu shortcut and the tool-dashboard's stopCommand (its stop and
# restart). The wrapper's `podman run` returns and the wrapper exits on its own, so the ports are free for the next
# start. Killing the wrapper's tree instead leaves the stop to the watchdog, seconds later.
param([string]$Name = 'tim-desk', [int]$StopTimeout = 30)
# Not 'Stop': in Windows PowerShell 5.1 a line of a native command's stderr could become a terminating error.
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'pino.ps1')
function Say($m, $level = 'info') { Write-Pino -Name stop-desk -Msg $m -Level $level }

$podman = (Get-Command podman.exe).Source
& $podman container exists $Name
if ($LASTEXITCODE -ne 0) { Say "no container $Name to stop"; exit 0 }
Say "stopping $Name"
$watch = [Diagnostics.Stopwatch]::StartNew()
$null = & $podman stop -t $StopTimeout $Name
if ($LASTEXITCODE -ne 0) { Say "podman stop exited with $LASTEXITCODE" 'error'; exit 1 }
Say "$Name stopped in $([int]$watch.Elapsed.TotalSeconds) s"
