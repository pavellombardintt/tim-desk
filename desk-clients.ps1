# PROTOTYPE: points the host's clients at TIM Desk's user lane (127.0.0.1:8481). Run it yourself, never from the agent.
#   .\desk-clients.ps1              git proxy for GIT_HOSTS, one kube context per KUBE_FORWARDS entry, a "TIM Desk"
#                                   browser profile for each installed browser (Start menu > TIM Desk)
# Reads %LOCALAPPDATA%\tim-desk\desk.env: GIT_HOSTS=https://host,...  KUBE_FORWARDS=<context>=<local port>:<host>:<port>,...
$ErrorActionPreference = 'Stop'
$cfg = Join-Path $env:LOCALAPPDATA 'tim-desk'
$lane = '127.0.0.1:8481'

function DeskEnv([string]$name) {
    $line = Get-Content (Join-Path $cfg 'desk.env') | Where-Object { $_ -match "^$name=" } | Select-Object -First 1
    if ($line) { (($line -split '=', 2)[1] -split '#')[0].Trim().Trim('"') } else { '' }
}

# git: only the TIM hosts go through the lane
foreach ($h in ((DeskEnv 'GIT_HOSTS') -split ',' | Where-Object { $_ })) {
    git config --global "http.$($h.TrimEnd('/'))/.proxy" "http://$lane"
    Write-Host "git: $h through the Desk"
}

# kube: one context per forward, through the Desk's TCP forward (no proxy-url: Lens opens shell and port-forward
# without it); the CA comes from the existing context that talks to the same endpoint directly.
$forwards = (DeskEnv 'KUBE_FORWARDS') -split ',' | Where-Object { $_ }
if ($forwards) {
    $kc = kubectl config view --raw -o json | ConvertFrom-Json
    $plugin = Join-Path $PSScriptRoot 'kube-token.ps1'
    kubectl config set-credentials tim-desk --exec-api-version=client.authentication.k8s.io/v1 `
        --exec-command=powershell.exe --exec-arg=-NoProfile --exec-arg=-NonInteractive `
        --exec-arg=-ExecutionPolicy --exec-arg=Bypass --exec-arg=-File "--exec-arg=$plugin" `
        --exec-interactive-mode=Never | Out-Null
    foreach ($item in $forwards) {
        $name, $spec = $item.Trim() -split '=', 2
        $local, $endpoint, $port = $spec -split ':'
        $direct = $kc.clusters | Where-Object { $_.cluster.server -in "https://$endpoint", "https://${endpoint}:$port" } | Select-Object -First 1
        if (-not $direct) { Write-Warning "kube: no context talks to https://$endpoint yet, cannot copy its CA: $name skipped"; continue }
        kubectl config set-cluster $name --server="https://127.0.0.1:$local" --tls-server-name=$endpoint | Out-Null
        kubectl config set "clusters.$name.certificate-authority-data" $direct.cluster.'certificate-authority-data' | Out-Null
        kubectl config set-context $name --cluster=$name --user=tim-desk | Out-Null
        Write-Host "kube: context $name -> 127.0.0.1:$local -> ${endpoint}:$port (CA from $($direct.name))"
    }
}

# browsers: a dedicated "TIM Desk" profile per installed browser, everything to the Desk; normal profiles untouched
function AppPath([string]$exe) {
    foreach ($root in 'HKCU:\SOFTWARE', 'HKLM:\SOFTWARE', 'HKLM:\SOFTWARE\WOW6432Node') {
        $k = Get-ItemProperty "$root\Microsoft\Windows\CurrentVersion\App Paths\$exe" -ErrorAction SilentlyContinue
        if ($k -and $k.'(default)' -and (Test-Path $k.'(default)')) { return $k.'(default)' }
    }
    # not every installer registers App Paths (Chrome doesn't, here): the install folders of the uninstall entries
    $roots = 'HKCU:\SOFTWARE', 'HKLM:\SOFTWARE', 'HKLM:\SOFTWARE\WOW6432Node' | ForEach-Object { "$_\Microsoft\Windows\CurrentVersion\Uninstall\*" }
    foreach ($dir in (Get-ItemProperty $roots -ErrorAction SilentlyContinue | Where-Object InstallLocation).InstallLocation) {
        $p = Join-Path $dir.Trim().Trim('"') $exe -ErrorAction SilentlyContinue
        if ($p -and (Test-Path $p)) { return $p }
    }
}
$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\TIM Desk'
New-Item -ItemType Directory -Force $menu | Out-Null
$shell = New-Object -ComObject WScript.Shell
function Shortcut([string]$label, [string]$exe, [string]$arguments) {
    $s = $shell.CreateShortcut((Join-Path $menu "TIM Desk - $label.lnk"))
    $s.TargetPath = $exe
    $s.Arguments = $arguments
    $s.Save()
    Write-Host "browser: Start menu > TIM Desk > TIM Desk - $label"
}
# browsers: a dedicated "TIM Desk" profile per installed browser. A PAC sends DESK_DOMAINS and 10.* to the Desk, the
# rest direct (Zscaler, as the normal profiles), so normal sites work with the Desk off too; TIM sites then fail with a
# proxy error. Firefox reads the PAC from a file, Chromium only from http(s) or data: URLs.
$domains = ((DeskEnv 'DESK_DOMAINS') -split ',' | ForEach-Object { "`"$($_.Trim())`"" }) -join ','
$pac = "function FindProxyForURL(u,h){var d=[$domains];for(var i=0;i<d.length;i++)if(dnsDomainIs(h,d[i]))" +
       "return `"PROXY $lane`";if(/^10\./.test(h))return `"PROXY $lane`";return `"DIRECT`"}"
$pacFile = Join-Path $cfg 'proxy.pac'
[IO.File]::WriteAllText($pacFile, $pac)
$ff = AppPath 'firefox.exe'
if ($ff) {
    $dir = Join-Path $cfg 'browsers\firefox'
    New-Item -ItemType Directory -Force $dir | Out-Null
    @(
        'user_pref("network.proxy.type", 2);'
        "user_pref(`"network.proxy.autoconfig_url`", `"file:///$($pacFile.Replace('\', '/'))`");"
        '// Desk off: a proxy error for TIM sites, never a silent direct connection through Zscaler'
        'user_pref("network.proxy.failover_direct", false);'
        'user_pref("browser.shell.checkDefaultBrowser", false);'
    ) | Set-Content -Encoding ASCII (Join-Path $dir 'user.js')
    Shortcut 'Firefox' $ff "-profile `"$dir`""
}
$pacData = 'data:application/x-ns-proxy-autoconfig;base64,' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pac))
foreach ($b in @(@{ Label = 'Edge'; Exe = 'msedge.exe' }, @{ Label = 'Chrome'; Exe = 'chrome.exe' }, @{ Label = 'Opera'; Exe = 'opera.exe' })) {
    $exe = AppPath $b.Exe
    if (-not $exe) { continue }
    $dir = Join-Path $cfg "browsers\$($b.Label.ToLower())"
    New-Item -ItemType Directory -Force $dir | Out-Null
    Shortcut $b.Label $exe "--user-data-dir=`"$dir`" --proxy-pac-url=`"$pacData`" --no-first-run --no-default-browser-check"
}
