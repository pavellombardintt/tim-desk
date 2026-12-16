# Starts TIM Desk for the tool-dashboard: gets the podman machine ready, starts a watchdog outside this process tree,
# then runs the container in the foreground. Arresta kills this script's process tree (taskkill /T /F, no signal, no
# finally): the watchdog notices and stops the container cleanly.
param(
    [string]$Name = 'tim-desk',
    [string]$Image = 'localhost/tim-desk',
    [int]$PagePort = 8479,
    [int]$AgentLanePort = 8480,
    [int]$UserLanePort = 8481,
    [int]$StopTimeout = 30
)
# No $ErrorActionPreference = 'Stop' and no 2>&1 around podman: in Windows PowerShell 5.1 a line of a native
# command's stderr would become a terminating error and kill the wrapper.
$podman = (Get-Command podman.exe).Source
function Say($m) { Write-Output "$(Get-Date -Format o) [wrapper] $m" }

& (Join-Path $PSScriptRoot 'prepare-machine.ps1') -Podman $podman
if ($LASTEXITCODE -ne 0) { Say 'podman machine not ready'; exit 1 }

# A watchdog created through WMI has WmiPrvSE as parent: taskkill /T does not reach it, nor does the dashboard's job.
$session = [guid]::NewGuid().ToString()
$watchdog = Join-Path $PSScriptRoot 'watchdog.ps1'
$watchdogLog = Join-Path $env:LOCALAPPDATA 'tim-desk\logs\watchdog.log'
$cmd = "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$watchdog`" -ParentPid $PID -Session $session -StopTimeout $StopTimeout -Podman `"$podman`" -Log `"$watchdogLog`""
$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$created = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; ProcessStartupInformation = $startup }
if ($created.ReturnValue -ne 0) { Say "watchdog not started (rc $($created.ReturnValue)): not starting a container nobody could stop"; exit 1 }
Say "watchdog pid $($created.ProcessId), session $session, log $watchdogLog"

& $podman run --rm --init --replace --name $Name --label "tim-desk.session=$session" --stop-timeout $StopTimeout `
    --network tim-desk `
    -p "127.0.0.1:${PagePort}:8479" -p "127.0.0.1:${AgentLanePort}:8480" -p "127.0.0.1:${UserLanePort}:8481" `
    $Image
Say "podman run exited with $LASTEXITCODE"
exit $LASTEXITCODE
