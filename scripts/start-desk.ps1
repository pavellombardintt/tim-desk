# Starts TIM Desk, from the "Avvia TIM Desk" Start menu shortcut or from the tool-dashboard: gets the podman machine
# ready, starts a watchdog outside this process tree, then runs the container in the foreground. Stopping it:
# stop-desk.ps1 ("Arresta TIM Desk", the dashboard's stopCommand); closing this window or killing its tree leaves the
# stop to the watchdog, which notices and stops the container cleanly.
param(
    [string]$Name = 'tim-desk',
    [string]$Image = 'localhost/tim-desk',
    [int]$PagePort = 8479,
    [int]$AgentLanePort = 8480,
    [int]$UserLanePort = 8481,
    [string]$SecretsVolume = 'tim-desk-secrets',
    [string]$ConfigDir = (Join-Path $env:LOCALAPPDATA 'tim-desk'),
    [int]$StopTimeout = 30,
    [switch]$Interactive  # from the "Avvia TIM Desk" shortcut: say it in a message box when the Desk does not start
)
# No $ErrorActionPreference = 'Stop' and no 2>&1 around podman: in Windows PowerShell 5.1 a line of a native
# command's stderr would become a terminating error and kill the wrapper.
$podman = (Get-Command podman.exe).Source
. (Join-Path $PSScriptRoot 'pino.ps1')
function Say($m, $level = 'info') { Write-Pino -Name wrapper -Msg $m -Level $level }
function Fail($m, $code = 1) {
    Say $m 'error'
    if ($Interactive) {
        Add-Type -AssemblyName PresentationFramework
        [Windows.MessageBox]::Show($m, 'TIM Desk') | Out-Null
    }
    exit $code
}
# The window of the "Avvia TIM Desk" shortcut; under the tool-dashboard there is no window to name.
try { $Host.UI.RawUI.WindowTitle = 'TIM Desk - chiudi questa finestra per fermarlo' } catch {}

& (Join-Path $PSScriptRoot 'prepare-machine.ps1') -Podman $podman
if ($LASTEXITCODE -ne 0) { Fail 'La macchina podman non è pronta: vedi i messaggi "machine" nel log.' }

# Started twice (the shortcut clicked again): `podman run --replace` would kill the running Desk and its levels.
# Only the "Avvia TIM Desk" shortcut opens the page; the tool-dashboard has its own Apri.
$open = Join-Path $PSScriptRoot 'open-desk.ps1'
if (& $podman ps -q --filter "name=^$Name$") {
    if ($Interactive) {
        Say "$Name is already running: opening the page instead"
        & $open -Name $Name -PagePort $PagePort -ConfigDir $ConfigDir
    } else {
        Say "$Name is already running"
    }
    exit 0
}

# A watchdog created through WMI has WmiPrvSE as parent: taskkill /T does not reach it, nor does the dashboard's job.
$session = [guid]::NewGuid().ToString()
$watchdog = Join-Path $PSScriptRoot 'watchdog.ps1'
$watchdogLog = Join-Path $env:LOCALAPPDATA 'tim-desk\logs\watchdog.log'
$cmd = "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$watchdog`" -ParentPid $PID -Session $session -StopTimeout $StopTimeout -Podman `"$podman`" -Log `"$watchdogLog`""
$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$created = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; ProcessStartupInformation = $startup }
if ($created.ReturnValue -ne 0) { Fail "Watchdog non avviato (rc $($created.ReturnValue)): non avvio un container che nessuno potrebbe fermare." }
Say "watchdog pid $($created.ProcessId), session $session, log $watchdogLog"

# From the "Avvia TIM Desk" shortcut only: opens the page, already unlocked, once the Desk's server is up (it gives up
# after 120 s). Not a job: its output goes to this console (the shortcut's window).
if ($Interactive) {
    Start-Process powershell.exe -NoNewWindow -ArgumentList "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$open`" -Name $Name -PagePort $PagePort -ConfigDir `"$ConfigDir`" -WaitSeconds 120"
}

# The helper on the host: "Client sull'host" on the page sets up git, kube, the browser profiles and the Start menu
# through it. It ends when this wrapper does.
$helper = Join-Path $PSScriptRoot 'host-helper.ps1'
Start-Process powershell.exe -NoNewWindow -ArgumentList "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$helper`" -Name $Name -PagePort $PagePort -UserLanePort $UserLanePort -ParentPid $PID -Podman `"$podman`""

# The notifier: a Windows toast for each confirmation the agent waits for, even with the browser closed. It ends when
# this wrapper does.
$notifier = Join-Path $PSScriptRoot 'notifier.ps1'
Start-Process powershell.exe -NoNewWindow -ArgumentList "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$notifier`" -Name $Name -PagePort $PagePort -ConfigDir `"$ConfigDir`" -ParentPid $PID -Podman `"$podman`""

# The user lane's TCP forwards, one per Kubernetes cluster of the configuration, from 8482: the Desk opens them at its
# start, so their ports are published now; a cluster added later needs a restart.
$forwards = @()
$folders = @()
$configFile = Join-Path $ConfigDir 'config.json'
if (Test-Path $configFile) {
    try { $config = Get-Content -Raw -Encoding UTF8 $configFile | ConvertFrom-Json }
    catch { $config = $null; Say "config.json not readable, no kube forwards and no Postman folders: $($_.Exception.Message)" 'warn' }
    $clusters = @($config.shared.clients.kube_clusters | Where-Object { $_ })
    for ($i = 0; $i -lt $clusters.Count; $i++) { $forwards += @('-p', "127.0.0.1:$(8482 + $i):$(8482 + $i)") }
    # The Postman folders of the Calls section, read and written by the Desk: C:\a\b on /host/c/a/b, as
    # tim_desk/postman_files.py looks for them. A folder added later needs a restart.
    foreach ($folder in @($config.personal.postman_folders | Where-Object { $_ })) {
        $path = ($folder -replace '/', '\').TrimEnd('\')
        if ($path -notmatch '^[A-Za-z]:\\.' -or -not (Test-Path -LiteralPath $path -PathType Container)) {
            Say "Postman folder not mounted, not found: $folder" 'warn'
            continue
        }
        $inside = '/host/' + $path.Substring(0, 1).ToLower() + '/' + ($path.Substring(3) -replace '\\', '/')
        $folders += @('-v', "${path}:${inside}")
    }
}

# The page key and the Desk secrets live in the volume, reachable from the host only with podman. The configuration
# (config.json, written by the page) lives in $ConfigDir on the host, mounted on /config. NET_ADMIN and the tun
# device: the 1st level's IPsec policies and routes, the 2nd level's tun1.
New-Item -ItemType Directory -Force $ConfigDir | Out-Null
& $podman run --rm --init --replace --name $Name --label "tim-desk.session=$session" --stop-timeout $StopTimeout `
    --network tim-desk --cap-add NET_ADMIN --device /dev/net/tun `
    -v "${SecretsVolume}:/var/lib/tim-desk" `
    -v "${ConfigDir}:/config" `
    -e "TIM_DESK_PAGE_ORIGIN=http://127.0.0.1:$PagePort" `
    -p "127.0.0.1:${PagePort}:8479" -p "127.0.0.1:${AgentLanePort}:8480" -p "127.0.0.1:${UserLanePort}:8481" `
    @forwards @folders `
    $Image
$code = $LASTEXITCODE
Say "podman run exited with $code"
# 0 after a clean stop; anything else is a Desk that did not start or stopped on its own (no image: build.ps1).
if ($code -ne 0) { Fail "TIM Desk si è fermato con codice $code (immagine mancante? lancia scripts\build.ps1)." $code }
exit 0
