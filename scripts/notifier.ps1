# The notifier of TIM Desk on the host: started by start-desk.ps1, it ends with it. It listens to the Desk's
# confirmations (GET /host/events, with the page key) and raises a native Windows toast under "TIM Desk" for each one
# pending: it expires with the confirmation, after 2 minutes, and goes away as soon as the confirmation is resolved.
# A click, on the popup or later in the notification centre, comes back to this process, which asks the Desk for a
# one-time link to that confirmation and opens it in the page's browser (browser.ps1), even with the browser closed:
# no other process, no window. Nothing leaves the PC. The page key stays in this process's memory, read with podman
# exec as host-helper.ps1 does, and read again after Regenerate.
param(
    [string]$Name = 'tim-desk',
    [int]$PagePort = 8479,
    [string]$ConfigDir = (Join-Path $env:LOCALAPPDATA 'tim-desk'),
    [int]$ParentPid = 0,  # the wrapper: the notifier ends when it does
    [string]$Podman = 'podman.exe'
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'pino.ps1')
. (Join-Path $PSScriptRoot 'browser.ps1')
function Say($m, $level = 'info') { Write-Pino -Name notifier -Msg $m -Level $level }
$base = "http://127.0.0.1:$PagePort"
$app = 'TIM Desk'
$group = 'conferme'

# The AUMID the toasts show under: for this Windows user only, no admin.
$aumid = "HKCU:\Software\Classes\AppUserModelId\$app"
if (-not (Test-Path $aumid)) { $null = New-Item -Path $aumid -Force }
Set-ItemProperty $aumid -Name DisplayName -Value $app

$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
# A toast's Activated is a WinRT event: Windows PowerShell cannot subscribe to it, and it fires on a thread with no
# runspace. This puts the clicked confirmations in a queue the loop below reads.
Add-Type -ReferencedAssemblies ([System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeMarshal].Assembly.Location) -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Reflection;
using System.Runtime.InteropServices.WindowsRuntime;

public static class TimDeskToastClicks {
    public static readonly ConcurrentQueue<string> Clicked = new ConcurrentQueue<string>();

    public static void Watch(object toast, string id) {
        EventInfo activated = toast.GetType().GetEvent("Activated");
        Type handlerType = activated.EventHandlerType;
        Delegate handler = Delegate.CreateDelegate(handlerType, new Click(id), typeof(Click).GetMethod("On"));
        Delegate add = Delegate.CreateDelegate(
            typeof(Func<,>).MakeGenericType(handlerType, typeof(EventRegistrationToken)), toast, activated.GetAddMethod());
        Delegate remove = Delegate.CreateDelegate(typeof(Action<EventRegistrationToken>), toast, activated.GetRemoveMethod());
        typeof(WindowsRuntimeMarshal).GetMethod("AddEventHandler").MakeGenericMethod(handlerType)
            .Invoke(null, new object[] { add, remove, handler });
    }

    class Click {
        readonly string id;
        public Click(string id) { this.id = id; }
        public void On(object sender, object args) { Clicked.Enqueue(id); }
    }
}
'@
$toasts = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app)
$history = [Windows.UI.Notifications.ToastNotificationManager]::History
$shown = @{}  # confirmation id -> its toast, while it is up: the reference keeps its click handler alive
$catalogPath = Join-Path (Split-Path $PSScriptRoot) 'tim_desk\static\messages.json'
$catalog = Get-Content -Raw -Encoding UTF8 $catalogPath | ConvertFrom-Json

function Escape($text) { [Security.SecurityElement]::Escape([string]$text) }

# The language from the personal configuration (ADR 0001), read at each toast so a change takes effect at once.
function ToastLanguage {
    $configured = ''
    try {
        $configured = [string](Get-Content -Raw -Encoding UTF8 (Join-Path $ConfigDir 'config.json') -ErrorAction Stop | ConvertFrom-Json).personal.language
    } catch {}
    $configured = $configured.Trim().ToLowerInvariant()
    if ($configured -eq 'it' -or $configured -eq 'en') { return $configured }
    if ([Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName -eq 'it') { return 'it' }
    return 'en'
}

function Format-DeskMessage($msg, [string]$lang) {
    if ($null -eq $msg) { return '' }
    if ($msg -is [string]) { return $msg }
    $code = [string]$msg.code
    $texts = $catalog.$lang
    $prop = $texts.PSObject.Properties[$code]
    $template = if ($prop) { [string]$prop.Value } else { $code }
    return [regex]::Replace($template, '\{([a-zA-Z0-9_]+)\}', {
        param($m)
        $key = $m.Groups[1].Value
        if ($null -eq $msg.params) { return '' }
        $p = $msg.params.PSObject.Properties[$key]
        if (-not $p) { return '' }
        return Format-DeskMessage $p.Value $lang
    })
}

function Show($c) {
    $lang = ToastLanguage
    $title = Format-DeskMessage ([pscustomobject]@{ code = 'toast_confirmation_title'; params = [pscustomobject]@{} }) $lang
    $sentence = Format-DeskMessage $c.sentence $lang
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml(@"
<toast launch="conferme/$($c.id)" duration="long">
  <visual><binding template="ToastGeneric">
    <text>$(Escape $title)</text>
    <text>$(Escape $sentence)</text>
    <text>$(Escape $c.technical)</text>
  </binding></visual>
</toast>
"@)
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $toast.Tag = "$($c.id)"
    $toast.Group = $group
    $toast.ExpirationTime = [DateTimeOffset]::Now.AddSeconds($c.expires_in)
    [TimDeskToastClicks]::Watch($toast, "$($c.id)")
    $toasts.Show($toast)
    $shown["$($c.id)"] = $toast
    Say "toast for confirmation $($c.id)"
}

function Hide($id) {
    if (-not $shown.ContainsKey("$id")) { return }
    $history.Remove("$id", $group, $app)
    $shown.Remove("$id")
    Say "toast for confirmation $id removed"
}

function HideAll {
    # The stream ended (the Desk stopped, or Regenerate): the toasts of a Desk that may not be there any more go; the
    # next stream announces again the confirmations still pending.
    if ($shown.Count) { $history.RemoveGroup($group, $app) }
    $shown.Clear()
}

function OpenClicked {
    $id = $null
    while ([TimDeskToastClicks]::Clicked.TryDequeue([ref]$id)) {
        Say "toast for confirmation $id clicked"
        try {
            $wc = New-Object Net.WebClient
            $wc.Proxy = $null  # 127.0.0.1, never through the corporate proxy or Zscaler
            $wc.Headers['Authorization'] = "Bearer $script:key"
            $url = ($wc.DownloadString("$base/login/link?to=conferme/$id") | ConvertFrom-Json).url
            Open-DeskLink $url $ConfigDir
        }
        catch { Say "confirmation $id not opened: $($_.Exception.Message)" 'warn' }
    }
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
    $request.Proxy = $null
    $request.Headers['Authorization'] = "Bearer $script:key"
    $request.Timeout = 10000
    $response = $request.GetResponse()
    try {
        $reader = New-Object IO.StreamReader($response.GetResponseStream(), [Text.Encoding]::UTF8)
        $kind = $null
        # Read in the background, so that a click is opened at once and a gone wrapper is noticed.
        $read = $reader.ReadLineAsync()
        $heard = Get-Date
        while (Alive) {
            OpenClicked
            if (-not $read.Wait(250)) {
                # The Desk sends a heartbeat every 15 s: a stream silent for longer is dead.
                if (((Get-Date) - $heard).TotalSeconds -gt 45) { return }
                continue
            }
            $line = $read.Result
            if ($null -eq $line) { return }
            $heard = Get-Date
            if ($line.StartsWith('event: ')) { $kind = $line.Substring(7) }
            elseif ($line.StartsWith('data: ')) {
                $c = $line.Substring(6) | ConvertFrom-Json
                if ($kind -eq 'pending' -and $c.expires_in -gt 0 -and -not $shown.ContainsKey("$($c.id)")) { Show $c }
                elseif ($kind -eq 'resolved') { Hide $c.id }
            }
            elseif (-not $line) { $kind = $null }
            $read = $reader.ReadLineAsync()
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
