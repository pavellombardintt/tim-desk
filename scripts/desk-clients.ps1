# Sets up the host's clients for TIM Desk. Run it yourself, never from the agent.
# Today: the Start menu folder "TIM Desk" with three shortcuts, so the Desk runs without the tool-dashboard too:
#   Avvia TIM Desk    start-desk.ps1 in a minimized window: the Desk runs while it is open, closing it stops the Desk
#   Arresta TIM Desk  stop-desk.ps1: stops the Desk cleanly
#   Apri TIM Desk     open-desk.ps1: a new unlocked tab of the page, without restarting the Desk
# -Remove undoes what this script sets on the host (also what the prototype's version set: the TIM Desk browser
# profiles, their PAC, the git proxy for the TIM hosts, the kube context through the Desk), and only that: the
# configuration, the logs and the tim-desk-secrets volume stay. It can be run again.
param([int]$PagePort = 8479, [int]$UserLanePort = 8481, [switch]$Remove)
$ErrorActionPreference = 'Stop'

$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\TIM Desk'
$data = Join-Path $env:LOCALAPPDATA 'tim-desk'

if ($Remove) {
    # A TIM Desk profile still open keeps its folder locked: close it first rather than kill someone's browser.
    $profiles = Join-Path $data 'browsers'
    $open = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine -like "*$profiles*" }
    if ($open) {
        $names = ($open | Select-Object -ExpandProperty Name -Unique) -join ', '
        throw "Close the TIM Desk browser profiles first (still running: $names), then run desk-clients.ps1 -Remove again."
    }
    $removed = 0

    # git: every http.<url>.proxy that points at the user lane, nothing else
    $lane = "http://127.0.0.1:$UserLanePort"
    foreach ($line in @(git config --global --get-regexp '^http\..+\.proxy$')) {
        $key, $value = "$line" -split ' ', 2
        if ($value -eq $lane) { git config --global --unset $key; Write-Host "git: $key removed"; $removed++ }
    }

    # kube: the contexts that use the Desk's user, their clusters, and the user
    if (Get-Command kubectl -ErrorAction SilentlyContinue) {
        $kc = kubectl config view -o json | ConvertFrom-Json
        $current = $kc.'current-context'
        foreach ($c in @($kc.contexts | Where-Object { $_.context.user -eq 'tim-desk' })) {
            kubectl config delete-context $c.name | Out-Null
            kubectl config delete-cluster $c.context.cluster | Out-Null
            if ($current -eq $c.name) { kubectl config unset current-context | Out-Null }
            Write-Host "kube: context and cluster $($c.name) removed"; $removed++
        }
        if (@($kc.users | Where-Object { $_.name -eq 'tim-desk' })) {
            kubectl config delete-user tim-desk | Out-Null
            Write-Host 'kube: user tim-desk removed'; $removed++
        }
    }

    # browsers: the TIM Desk profiles and their PAC; the everyday profiles were never touched
    foreach ($path in @($profiles, (Join-Path $data 'proxy.pac'))) {
        if (Test-Path $path) { Remove-Item -Recurse -Force $path; Write-Host "removed $path"; $removed++ }
    }
    if (Test-Path $menu) {
        $items = (Get-ChildItem $menu | Select-Object -ExpandProperty BaseName) -join ', '
        Remove-Item -Recurse -Force $menu
        Write-Host "Start menu > TIM Desk removed ($items)"; $removed++
    }
    Write-Host $(if ($removed) { 'done; kept: the configuration, the logs and the tim-desk-secrets volume' } else { 'nothing to remove' })
    exit 0
}

New-Item -ItemType Directory -Force $menu | Out-Null
$shell = New-Object -ComObject WScript.Shell
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

function Shortcut([string]$label, [string]$script, [string]$arguments, [string]$description, [switch]$Hidden) {
    $s = $shell.CreateShortcut((Join-Path $menu "$label.lnk"))
    $s.TargetPath = $powershell
    $hide = if ($Hidden) { '-WindowStyle Hidden ' } else { '' }
    $s.Arguments = "-NoProfile -ExecutionPolicy Bypass $hide-File `"$(Join-Path $PSScriptRoot $script)`" $arguments"
    $s.WorkingDirectory = Split-Path $PSScriptRoot
    $s.WindowStyle = 7  # minimized: no console flashing on the screen
    $s.Description = $description
    $s.Save()
    Write-Host "Start menu > TIM Desk > $label"
}

Shortcut 'Avvia TIM Desk' 'start-desk.ps1' "-PagePort $PagePort -Interactive" `
    'Avvia TIM Desk in una finestra ridotta a icona: chiuderla ferma il Desk'
Shortcut 'Arresta TIM Desk' 'stop-desk.ps1' '' 'Ferma TIM Desk in modo pulito' -Hidden
Shortcut 'Apri TIM Desk' 'open-desk.ps1' "-PagePort $PagePort -Interactive" `
    'Apre la pagina di TIM Desk in una scheda nuova, già sbloccata' -Hidden
