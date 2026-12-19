# Opens the TIM Desk page in a new browser tab, already unlocked: reads the page key from the container with
# `podman exec`, asks the Desk for a one-time link (60 s, one use) and opens it. The key stays in this process's
# memory, never in a file. Run by start-desk.ps1 at every start, by Apri in the tool-dashboard (its openCommand), by
# the "Apri TIM Desk" Start menu shortcut and by the click on a toast (the tim-desk: protocol, see notifier.ps1).
param(
    [string]$Name = 'tim-desk',
    [int]$PagePort = 8479,
    [int]$WaitSeconds = 0,  # how long to wait for the Desk's server to come up
    [string]$Browser = '',   # App Paths name (chrome.exe, msedge.exe, firefox.exe); empty: the Windows default browser
    [switch]$Print,          # from Apri in the tool-dashboard: write the link on stdout, the dashboard's page opens it
    [switch]$Interactive,    # from the shortcut: say it in a message box when the Desk is off
    [string]$Uri = ''        # from a toast: tim-desk:<section>[/<id>], the part of the page to open
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'pino.ps1')
function Say($m, $level = 'info') { Write-Pino -Name open-desk -Msg $m -Level $level }
function Fail($m) {
    Say $m 'error'
    if ($Interactive) {
        Add-Type -AssemblyName PresentationFramework
        [Windows.MessageBox]::Show($m, 'TIM Desk') | Out-Null
    }
    exit 1
}

$base = "http://127.0.0.1:$PagePort"
$client = New-Object Net.WebClient
$client.Proxy = $null  # 127.0.0.1, never through the corporate proxy or Zscaler
$deadline = (Get-Date).AddSeconds($WaitSeconds)
while ($true) {
    try { $null = $client.DownloadString("$base/healthz"); break } catch {}
    if ((Get-Date) -ge $deadline) { Fail "TIM Desk non è avviato: avvialo da Start > TIM Desk > Avvia TIM Desk (o dalla tool-dashboard)." }
    Start-Sleep -Seconds 1
}

$podman = (Get-Command podman.exe -ErrorAction SilentlyContinue).Source
if (-not $podman) { Fail 'podman non trovato.' }
$out = & $podman exec $Name /opt/desk/bin/python -m tim_desk.page_key
# Not `| Select-Object -First 1`: it stops the native command early and spoils $LASTEXITCODE.
$key = @($out)[0]
if ($LASTEXITCODE -ne 0 -or -not $key) { Fail 'Non riesco a leggere la chiave della pagina dal container.' }

$client.Headers['Authorization'] = "Bearer $($key.Trim())"
$to = ''
if ($Uri) {
    if ($Uri -notmatch '^tim-desk:(//)?([a-z]+(/\d+)?)/?$') { Fail "Link di TIM Desk non valido: $Uri" }
    $to = "?to=$($Matches[2])"
}
try { $url = ($client.DownloadString("$base/login/link$to") | ConvertFrom-Json).url }
catch { Fail "Il Desk non ha dato il link monouso: $($_.Exception.Message)" }
if ($Print) {
    # The tool-dashboard keeps this line out of its log and opens it in the browser where Apri was clicked.
    Write-Output $url
    Say 'one-time link handed to the tool-dashboard'
    exit 0
}
# The cookie goes to the browser that opens the link: the default one, unless -Browser names another.
$exe = if ($Browser) {
    foreach ($root in 'HKCU:\SOFTWARE', 'HKLM:\SOFTWARE', 'HKLM:\SOFTWARE\WOW6432Node') {
        $k = Get-ItemProperty "$root\Microsoft\Windows\CurrentVersion\App Paths\$Browser" -ErrorAction SilentlyContinue
        if ($k -and $k.'(default)' -and (Test-Path $k.'(default)')) { $k.'(default)'; break }
    }
}
if ($exe) { Start-Process $exe -ArgumentList $url }
else {
    if ($Browser) { Say "$Browser not found, using the default browser" }
    Start-Process $url
}
Say 'page opened with a one-time link'
