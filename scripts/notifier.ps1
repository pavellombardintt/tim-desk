# The notifier of TIM Desk on the host: started by start-desk.ps1, it ends with it. It listens to the Desk's
# confirmations (GET /host/events, with the page key) and raises a native Windows toast under "TIM Desk" for each one
# pending: it expires with the confirmation, after 2 minutes, and goes away as soon as the confirmation is resolved.
# A click opens Edge on that confirmation, even with the browser closed, through the tim-desk: protocol: open-desk.ps1
# asks the Desk for a one-time link at that moment. Nothing leaves the PC. The page key stays in this process's
# memory, read with podman exec as host-helper.ps1 does, and read again after Rigenera.
param(
    [string]$Name = 'tim-desk',
    [int]$PagePort = 8479,
    [int]$ParentPid = 0,  # the wrapper: the notifier ends when it does
    [string]$Podman = 'podman.exe'
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'pino.ps1')
function Say($m, $level = 'info') { Write-Pino -Name notifier -Msg $m -Level $level }
$base = "http://127.0.0.1:$PagePort"
$app = 'TIM Desk'
$group = 'conferme'

# The AUMID the toasts show under, and the protocol of their click: both for this Windows user only, no admin.
function Key($path) { if (-not (Test-Path $path)) { $null = New-Item -Path $path -Force } }
$classes = 'HKCU:\Software\Classes'
Key "$classes\AppUserModelId\$app"
Set-ItemProperty "$classes\AppUserModelId\$app" -Name DisplayName -Value $app
$open = Join-Path $PSScriptRoot 'open-desk.ps1'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
Key "$classes\tim-desk\shell\open\command"
Set-ItemProperty "$classes\tim-desk" -Name '(default)' -Value 'URL:TIM Desk'
Set-ItemProperty "$classes\tim-desk" -Name 'URL Protocol' -Value ''
Set-ItemProperty "$classes\tim-desk\shell\open\command" -Name '(default)' -Value (
    "`"$powershell`" -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$open`" " +
    "-Name $Name -PagePort $PagePort -Browser msedge.exe -Interactive -Uri `"%1`"")

$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$toasts = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app)
$history = [Windows.UI.Notifications.ToastNotificationManager]::History
$shown = @{}  # confirmation id -> $true, while its toast is up

function Escape($text) { [Security.SecurityElement]::Escape([string]$text) }

function Show($c) {
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml(@"
<toast activationType="protocol" launch="tim-desk:conferme/$($c.id)" duration="long">
  <visual><binding template="ToastGeneric">
    <text>L'agente aspetta la tua conferma</text>
    <text>$(Escape $c.sentence)</text>
    <text>$(Escape $c.technical)</text>
  </binding></visual>
</toast>
"@)
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $toast.Tag = "$($c.id)"
    $toast.Group = $group
    $toast.ExpirationTime = [DateTimeOffset]::Now.AddSeconds($c.expires_in)
    $toasts.Show($toast)
    $shown["$($c.id)"] = $true
    Say "toast for confirmation $($c.id)"
}

function Hide($id) {
    if (-not $shown.ContainsKey("$id")) { return }
    $history.Remove("$id", $group, $app)
    $shown.Remove("$id")
    Say "toast for confirmation $id removed"
}

function HideAll {
    # The stream ended (the Desk stopped, or Rigenera): the toasts of a Desk that may not be there any more go; the
    # next stream announces again the confirmations still pending.
    if ($shown.Count) { $history.RemoveGroup($group, $app) }
    $shown.Clear()
}

function Alive { -not $ParentPid -or (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue) }

function PageKey {
    # Only once the Desk answers: while it starts, a podman exec every few seconds would slow podman run down.
    $wc = New-Object Net.WebClient
    $wc.Proxy = $null
    try { $null = $wc.DownloadString("$base/healthz") } catch { return }
    $out = & $Podman exec $Name /opt/desk/bin/python -m tim_desk.page_key 2>$null
    $key = @($out)[0]
    if ($LASTEXITCODE -eq 0 -and $key) { $key.Trim() }
}

function Listen {
    $request = [Net.HttpWebRequest]::Create("$base/host/events")
    $request.Proxy = $null  # 127.0.0.1, never through the corporate proxy or Zscaler
    $request.Headers['Authorization'] = "Bearer $script:key"
    $request.Timeout = 10000
    $request.ReadWriteTimeout = 45000  # the Desk sends a heartbeat every 15 s
    $response = $request.GetResponse()
    try {
        $reader = New-Object IO.StreamReader($response.GetResponseStream(), [Text.Encoding]::UTF8)
        $kind = $null
        # Each line, heartbeats included, is a chance to notice that the wrapper is gone.
        while ((Alive) -and $null -ne ($line = $reader.ReadLine())) {
            if ($line.StartsWith('event: ')) { $kind = $line.Substring(7) }
            elseif ($line.StartsWith('data: ')) {
                $c = $line.Substring(6) | ConvertFrom-Json
                if ($kind -eq 'pending' -and $c.expires_in -gt 0 -and -not $shown.ContainsKey("$($c.id)")) { Show $c }
                elseif ($kind -eq 'resolved') { Hide $c.id }
            }
            elseif (-not $line) { $kind = $null }
        }
    }
    finally { $response.Close() }
}

$key = $null
$lastError = $null
while (Alive) {
    if (-not $key) {
        $key = PageKey
        if (-not $key) { Start-Sleep -Seconds 2; continue }
        Say 'ready: a toast for each confirmation the agent waits for'
    }
    try { Listen; $lastError = $null }
    catch {
        # 401: the page key was regenerated. Anything else: the Desk is not up (yet, or any more).
        $e = $_.Exception
        while ($e.InnerException -and -not ($e -is [Net.WebException])) { $e = $e.InnerException }
        if ($e -is [Net.WebException] -and $e.Response -and [int]$e.Response.StatusCode -eq 401) { $key = $null }
        elseif ($e.Message -ne $lastError) { $lastError = $e.Message; Say "the Desk does not answer: $lastError" 'warn' }
    }
    HideAll
    Start-Sleep -Seconds 2
}
HideAll
