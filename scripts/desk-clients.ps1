# Sets up the host's clients for TIM Desk. Run it yourself, never from the agent.
# Today: the "Apri TIM Desk" Start menu shortcut, which opens a new unlocked tab of the page without restarting the
# Desk (it asks the running Desk for a one-time link, see open-desk.ps1).
param([int]$PagePort = 8479)
$ErrorActionPreference = 'Stop'

$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\TIM Desk'
New-Item -ItemType Directory -Force $menu | Out-Null
$shell = New-Object -ComObject WScript.Shell

$open = Join-Path $PSScriptRoot 'open-desk.ps1'
$s = $shell.CreateShortcut((Join-Path $menu 'Apri TIM Desk.lnk'))
$s.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$s.Arguments = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$open`" -PagePort $PagePort -Interactive"
$s.WindowStyle = 7  # minimized: no console flashing on the screen
$s.Description = 'Apre la pagina di TIM Desk in una scheda nuova, già sbloccata'
$s.Save()
Write-Host 'Start menu > TIM Desk > Apri TIM Desk'
