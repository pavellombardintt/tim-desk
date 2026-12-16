# Sets up the host's clients for TIM Desk. Run it yourself, never from the agent.
# Today: the Start menu folder "TIM Desk" with three shortcuts, so the Desk runs without the tool-dashboard too:
#   Avvia TIM Desk    start-desk.ps1 in a minimized window: the Desk runs while it is open, closing it stops the Desk
#   Arresta TIM Desk  stop-desk.ps1: stops the Desk cleanly
#   Apri TIM Desk     open-desk.ps1: a new unlocked tab of the page, without restarting the Desk
param([int]$PagePort = 8479)
$ErrorActionPreference = 'Stop'

$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\TIM Desk'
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
