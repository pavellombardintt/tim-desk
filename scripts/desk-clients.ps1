# Sets up the host's clients for TIM Desk. Run it yourself, never from the agent.
# Without parameters it shows a checklist of the clients it can set up, each with what it does, "già configurato" on
# those already there; -Clients chooses without asking. Running it again rewrites what is already set up.
#   menu              the Start menu folder "TIM Desk": Avvia TIM Desk (start-desk.ps1 in a minimized window: the Desk
#                     runs while it is open), Arresta TIM Desk (stop-desk.ps1), Apri TIM Desk (open-desk.ps1: a new
#                     unlocked tab of the page)
#   git               http.https://<GitLab>/.proxy towards the user lane, only for the GitLab host of the configuration
#   kube              one kube context tim-desk-<name> per cluster of the configuration: the Desk's TCP forward,
#                     tls-server-name and CA from the Desk (gcloud must be logged in), the exec plugin kube-token.ps1
#   browser-<name>    a TIM Desk profile for each Chromium browser found (Edge, Chrome): its own --user-data-dir under
#                     %LOCALAPPDATA%\tim-desk\browsers and a data: PAC sending only the levels' domains and 10.* to the
#                     user lane, with a Start menu shortcut. The everyday profiles, the Chrome policies and the system
#                     proxy are never touched.
#   skills            the agent's skills of this repo (skills\, such as evo-access-v2) copied into ~\.copilot\skills,
#                     replacing the copies already there; the other skills (evo-access v1 included) are untouched
# git and the browsers read %LOCALAPPDATA%\tim-desk\config.json; kube asks the running Desk.
# -Remove lists what is set up on this PC (also what the prototype's version set), lets you tick what to remove and
# asks to confirm. It never touches the configuration, the logs or the tim-desk-secrets volume.
# -List prints the catalog as JSON (name, label, description, installed, can_add), for host-helper.ps1.
param([int]$PagePort = 8479, [int]$UserLanePort = 8481, [switch]$Remove, [string[]]$Clients, [switch]$List)
$ErrorActionPreference = 'Stop'
# "-Clients git,kube" through -File arrives as one string.
$Clients = @($Clients | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })

$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\TIM Desk'
$data = Join-Path $env:LOCALAPPDATA 'tim-desk'
$profiles = Join-Path $data 'browsers'
$lane = "http://127.0.0.1:$UserLanePort"
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$menuShortcuts = 'Avvia TIM Desk', 'Arresta TIM Desk', 'Apri TIM Desk'
$chromium = @(@{ Name = 'edge'; Label = 'Edge'; Exe = 'msedge.exe' }, @{ Name = 'chrome'; Label = 'Chrome'; Exe = 'chrome.exe' })
$skillsSource = Join-Path (Split-Path $PSScriptRoot) 'skills'
$skillsTarget = Join-Path $HOME '.copilot\skills'
$deskSkills = @(Get-ChildItem $skillsSource -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })

function Shortcut([string]$label, [string]$script, [string]$arguments, [string]$description, [switch]$Hidden) {
    New-Item -ItemType Directory -Force $menu | Out-Null
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $menu "$label.lnk"))
    $s.TargetPath = $powershell
    $hide = if ($Hidden) { '-WindowStyle Hidden ' } else { '' }
    $s.Arguments = "-NoProfile -ExecutionPolicy Bypass $hide-File `"$(Join-Path $PSScriptRoot $script)`" $arguments"
    $s.WorkingDirectory = Split-Path $PSScriptRoot
    $s.WindowStyle = 7  # minimized: no console flashing on the screen
    $s.Description = $description
    $s.Save()
    Write-Host "Start menu > TIM Desk > $label"
}

function Remove-Path([string]$path) {
    if (Test-Path $path) { Remove-Item -Recurse -Force $path; Write-Host "removed $path" }
}

# The Start menu folder goes once nothing of TIM Desk is left in it.
function Remove-MenuIfEmpty {
    if ((Test-Path $menu) -and -not (Get-ChildItem $menu)) { Remove-Item $menu; Write-Host 'Start menu > TIM Desk removed' }
}

function GitLaneKeys {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return }
    @(git config --global --get-regexp '^http\..+\.proxy$') | ForEach-Object {
        $key, $value = "$_" -split ' ', 2
        if ($value -eq $lane) { $key }
    }
}

function KubeDeskContexts {
    if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) { return @() }
    $kc = kubectl config view -o json | ConvertFrom-Json
    @($kc.contexts | Where-Object { $_.context.user -eq 'tim-desk' })
}

function KubeHasDeskUser {
    if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) { return $false }
    [bool](@((kubectl config view -o json | ConvertFrom-Json).users) | Where-Object { $_.name -eq 'tim-desk' })
}

function DeskConfig {
    $file = Join-Path $data 'config.json'
    if (-not (Test-Path $file)) { throw "manca $file`: configura prima il Desk dalla sua pagina" }
    Get-Content -Raw -Encoding UTF8 $file | ConvertFrom-Json
}

# One of the user lane's own answers, straight to the Desk on loopback (never through the system proxy).
function DeskLane([string]$path) {
    $wc = New-Object System.Net.WebClient
    $wc.Proxy = $null
    $wc.Encoding = [Text.Encoding]::UTF8
    try { $wc.DownloadString("$lane$path") | ConvertFrom-Json }
    catch [Net.WebException] {
        $why = $_.Exception.Message
        if ($_.Exception.Response) { $why = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd().Trim() }
        throw "il Desk non risponde su $lane$path ($why)"
    }
}

# Where a browser is installed: App Paths, else the install folders of the uninstall entries (Chrome does not always
# register App Paths).
function AppPath([string]$exe) {
    foreach ($root in 'HKCU:\SOFTWARE', 'HKLM:\SOFTWARE', 'HKLM:\SOFTWARE\WOW6432Node') {
        $k = Get-ItemProperty "$root\Microsoft\Windows\CurrentVersion\App Paths\$exe" -ErrorAction SilentlyContinue
        if ($k -and $k.'(default)' -and (Test-Path $k.'(default)')) { return $k.'(default)' }
    }
    $roots = 'HKCU:\SOFTWARE', 'HKLM:\SOFTWARE', 'HKLM:\SOFTWARE\WOW6432Node' | ForEach-Object { "$_\Microsoft\Windows\CurrentVersion\Uninstall\*" }
    foreach ($dir in @(Get-ItemProperty $roots -ErrorAction SilentlyContinue | Where-Object InstallLocation).InstallLocation) {
        $p = Join-Path $dir.Trim().Trim('"') $exe -ErrorAction SilentlyContinue
        if ($p -and (Test-Path $p)) { return $p }
    }
}

# The TIM Desk profiles' PAC, as a data: URL (Chromium takes a PAC only from http(s) or data:): the domains of the
# 1st and 2nd level and 10.* go to the user lane, everything else direct, so normal sites work with the Desk off too.
function BrowserPac {
    $shared = (DeskConfig).shared
    $domains = @(@($shared.level1.domains) + @($shared.level2.domains) | ForEach-Object { "$_" -split '[\s,;]+' } |
        ForEach-Object { ("$_".Trim().ToLower() -replace '^[a-z][a-z0-9+.-]*://', '' -split '[/:?#]')[0].TrimStart('.') } |
        Where-Object { $_ -match '^[a-z0-9.-]+$' } | Sort-Object -Unique)
    if (-not $domains) { Write-Warning 'nessun dominio del 1° o del 2° livello in Configurazione: il profilo manda al Desk solo 10.*' }
    $list = ($domains | ForEach-Object { "'$_'" }) -join ','
    $proxy = "PROXY 127.0.0.1:$UserLanePort"
    $pac = "function FindProxyForURL(u,h){h=h.toLowerCase();var d=[$list];for(var i=0;i<d.length;i++)" +
           "if(h==d[i]||dnsDomainIs(h,'.'+d[i]))return '$proxy';if(/^10\./.test(h))return '$proxy';return 'DIRECT'}"
    'data:application/x-ns-proxy-autoconfig;base64,' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pac))
}

function BrowserShortcut([string]$label, [string]$exe, [string]$arguments) {
    New-Item -ItemType Directory -Force $menu | Out-Null
    $path = Join-Path $menu "TIM Desk - $label.lnk"
    $shell = New-Object -ComObject WScript.Shell
    $s = $shell.CreateShortcut($path)
    $s.TargetPath = $exe
    $s.Arguments = $arguments
    $s.Description = "$label con il profilo TIM Desk: la rete TIM passa dal Desk"
    $s.Save()
    # A shortcut that kept only part of the PAC would send TIM hosts direct, silently.
    if ($shell.CreateShortcut($path).Arguments -ne $arguments) {
        Remove-Item $path
        throw "Windows non tiene argomenti così lunghi nel collegamento: troppi domini nel PAC"
    }
    Write-Host "Start menu > TIM Desk > TIM Desk - $label"
}

# The clients: what each sets up, how to tell it is there, how to add it and how to remove it. An entry without Add
# can only be removed (the prototype set it up; its ticket brings it back).
$catalog = [Collections.Generic.List[object]]::new()
$catalog.Add([pscustomobject]@{
    Name = 'menu'
    Label = 'Collegamenti nel menu Start'
    Description = 'Start > TIM Desk: Avvia TIM Desk (lo avvia in una finestra ridotta a icona; chiuderla lo ferma), Arresta TIM Desk e Apri TIM Desk (una scheda nuova della pagina, già sbloccata).'
    Installed = { [bool]($menuShortcuts | Where-Object { Test-Path (Join-Path $menu "$_.lnk") }) }
    Add = {
        Shortcut 'Avvia TIM Desk' 'start-desk.ps1' "-PagePort $PagePort -Interactive" `
            'Avvia TIM Desk in una finestra ridotta a icona: chiuderla ferma il Desk'
        Shortcut 'Arresta TIM Desk' 'stop-desk.ps1' '' 'Ferma TIM Desk in modo pulito' -Hidden
        Shortcut 'Apri TIM Desk' 'open-desk.ps1' "-PagePort $PagePort -Interactive" `
            'Apre la pagina di TIM Desk in una scheda nuova, già sbloccata' -Hidden
    }
    Remove = {
        foreach ($s in $menuShortcuts) { Remove-Path (Join-Path $menu "$s.lnk") }
        Remove-MenuIfEmpty
    }
})
$catalog.Add([pscustomobject]@{
    Name = 'git'
    Label = 'Proxy git per GitLab TIM'
    Description = "git passa dalla corsia utente ($lane) solo per l'host del GitLab TIM della configurazione (http.<host>.proxy); gli altri remote restano come sono."
    Installed = { [bool](GitLaneKeys) }
    Add = {
        $gitlab = "$((DeskConfig).shared.clients.gitlab)".Trim() -replace '^https?://', '' -replace '/.*$', ''
        if (-not $gitlab) { throw "manca l'host del GitLab TIM in Configurazione (Client)" }
        if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'git non è installato' }
        # Only one host at a time: a GitLab host changed in the configuration replaces the old one.
        foreach ($key in GitLaneKeys) { git config --global --unset $key }
        git config --global "http.https://$gitlab/.proxy" $lane
        Write-Host "git: https://$gitlab/ through the user lane ($lane)"
    }
    Remove = { foreach ($key in GitLaneKeys) { git config --global --unset $key; Write-Host "git: $key removed" } }
})
$catalog.Add([pscustomobject]@{
    Name = 'kube'
    Label = 'Contesti kube attraverso il Desk'
    Description = "Un contesto tim-desk-<nome> per cluster della configurazione (per esempio tim-desk-collaudo), con l'inoltro TCP del Desk e il token di gcloud del Desk (kube-token.ps1), per kubectl e Lens. Serve il Desk avviato con il login gcloud. Gli altri contesti restano."
    Installed = { [bool](KubeDeskContexts) -or (KubeHasDeskUser) }
    Add = {
        if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) { throw 'kubectl non è nel PATH' }
        $clusters = @((DeskLane '/kube/clusters').clusters)
        if (-not $clusters) { throw 'nessun cluster Kubernetes in Configurazione (Client) quando il Desk è partito: aggiungilo e riavvia il Desk' }
        $plugin = Join-Path $PSScriptRoot 'kube-token.ps1'
        kubectl config set-credentials tim-desk --exec-api-version=client.authentication.k8s.io/v1 `
            --exec-command=powershell.exe --exec-arg=-NoProfile --exec-arg=-NonInteractive `
            --exec-arg=-ExecutionPolicy --exec-arg=Bypass --exec-arg=-File "--exec-arg=$plugin" `
            --exec-arg=-UserLanePort "--exec-arg=$UserLanePort" --exec-interactive-mode=Never | Out-Null
        foreach ($c in $clusters) {
            $name = "tim-desk-$($c.name)"
            # The forward carries TLS untouched: the cluster's own certificate, checked against its CA and endpoint.
            kubectl config set-cluster $name --server="https://127.0.0.1:$($c.port)" --tls-server-name=$($c.endpoint) | Out-Null
            kubectl config set "clusters.$name.certificate-authority-data" $c.ca | Out-Null
            kubectl config set-context $name --cluster=$name --user=tim-desk | Out-Null
            Write-Host "kube: context $name -> 127.0.0.1:$($c.port) -> $($c.endpoint)"
        }
    }
    Remove = {
        $current = (kubectl config view -o json | ConvertFrom-Json).'current-context'
        foreach ($c in KubeDeskContexts) {
            kubectl config delete-context $c.name | Out-Null
            kubectl config delete-cluster $c.context.cluster | Out-Null
            if ($current -eq $c.name) { kubectl config unset current-context | Out-Null }
            Write-Host "kube: context and cluster $($c.name) removed"
        }
        if (KubeHasDeskUser) { kubectl config delete-user tim-desk | Out-Null; Write-Host 'kube: user tim-desk removed' }
    }
})
$catalog.Add([pscustomobject]@{
    Name = 'skills'
    Label = "Skill dell'agente"
    Description = "Copia le skill di TIM Desk ($($deskSkills -join ', ')) in $skillsTarget, sostituendo quelle già copiate: con loro l'agente entra nella rete TIM solo dalla corsia agente. Le altre skill, evo-access (v1, con la VM) compresa, non cambiano."
    Installed = { [bool]($deskSkills | Where-Object { Test-Path (Join-Path $skillsTarget "$_\SKILL.md") }) }
    Add = {
        if (-not $deskSkills) { throw "nessuna skill in $skillsSource" }
        New-Item -ItemType Directory -Force $skillsTarget | Out-Null
        foreach ($s in $deskSkills) {
            $to = Join-Path $skillsTarget $s
            if (Test-Path $to) {
                # Only a copy of a skill is replaced: a folder of the same name with something else stays.
                if (-not (Test-Path (Join-Path $to 'SKILL.md'))) { throw "$to c'è già e non è una skill: spostala e riprova" }
                Remove-Item -Recurse -Force $to
            }
            Copy-Item -Recurse (Join-Path $skillsSource $s) $to
            Write-Host "skill $s -> $to"
        }
    }
    Remove = { foreach ($s in $deskSkills) { if (Test-Path (Join-Path $skillsTarget "$s\SKILL.md")) { Remove-Path (Join-Path $skillsTarget $s) } } }
})
# The TIM Desk profiles: one per Chromium browser found, plus any profile folder already there (the prototype made them
# for Firefox and Opera too: those can only be removed).
$browsers = [ordered]@{}
foreach ($b in $chromium) {
    $exe = AppPath $b.Exe
    if ($exe) { $browsers[$b.Name] = @{ Label = $b.Label; Exe = $exe } }
}
foreach ($dir in @(Get-ChildItem $profiles -Directory -ErrorAction SilentlyContinue)) {
    if (-not $browsers.Contains($dir.Name)) { $browsers[$dir.Name] = @{ Label = (Get-Culture).TextInfo.ToTitleCase($dir.Name); Exe = $null } }
}
foreach ($name in $browsers.Keys) {
    $b = $browsers[$name]
    $catalog.Add([pscustomobject]@{
        Name = "browser-$name"
        Label = "Profilo TIM Desk di $($b.Label)"
        Description = "Un $($b.Label) a parte, con la sua cartella ($(Join-Path $profiles $name)) e il collegamento Start > TIM Desk > TIM Desk - $($b.Label): manda al Desk solo i domini del 1° e del 2° livello e 10.*, il resto esce come sempre. I profili di tutti i giorni, le policy e il proxy di sistema non cambiano."
        Path = Join-Path $profiles $name
        Browser = $b.Label
        Exe = $b.Exe
        Installed = { param($item) (Test-Path $item.Path) -or (Test-Path (Join-Path $menu "TIM Desk - $($item.Browser).lnk")) }
        Add = if ($b.Exe) {
            {
                param($item)
                New-Item -ItemType Directory -Force $item.Path | Out-Null
                # A separate Chromium instance: --proxy-pac-url holds only for the process it starts, which owns this
                # --user-data-dir.
                BrowserShortcut $item.Browser $item.Exe ("--user-data-dir=`"$($item.Path)`" --proxy-pac-url=`"$(BrowserPac)`" " +
                    '--no-first-run --no-default-browser-check')
            }
        } else { $null }
        Remove = {
            param($item)
            # A profile still open keeps its folder locked: close it rather than kill someone's browser.
            if (Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine -like "*$($item.Path)*" }) {
                throw "chiudi prima il profilo TIM Desk di $($item.Browser)"
            }
            Remove-Path $item.Path
            Remove-Path (Join-Path $menu "TIM Desk - $($item.Browser).lnk")
            if (-not (Get-ChildItem $profiles -ErrorAction SilentlyContinue)) {
                Remove-Path $profiles
                Remove-Path (Join-Path $data 'proxy.pac')
            }
            Remove-MenuIfEmpty
        }
    })
}

function Select-Clients($items, [bool]$removing) {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    [Windows.Forms.Application]::EnableVisualStyles()
    $form = New-Object Windows.Forms.Form -Property @{
        Text = if ($removing) { 'TIM Desk: cosa rimuovere' } else { 'TIM Desk: client da configurare' }
        StartPosition = 'CenterScreen'; FormBorderStyle = 'FixedDialog'; MaximizeBox = $false; MinimizeBox = $false
        AutoSize = $true; AutoSizeMode = 'GrowAndShrink'; TopMost = $true
        Font = New-Object Drawing.Font('Segoe UI', 9)
    }
    # The margin from the window's edges lives in the panel: the form's own Padding applies only to docked controls.
    $list = New-Object Windows.Forms.FlowLayoutPanel -Property @{
        FlowDirection = 'TopDown'; WrapContents = $false; AutoSize = $true; Padding = New-Object Windows.Forms.Padding(20, 16, 20, 14)
    }
    $intro = if ($removing) { 'Questo è ciò che TIM Desk ha configurato su questo PC. Spunta cosa rimuovere: prima di farlo ti chiedo conferma. Configurazione, log e segreti restano.' }
             else { 'Spunta i client da configurare per TIM Desk. Puoi rilanciare lo script quando vuoi: ciò che è già configurato viene riscritto, il resto non cambia.' }
    $list.Controls.Add((New-Object Windows.Forms.Label -Property @{ Text = $intro; AutoSize = $true; MaximumSize = New-Object Drawing.Size(480, 0); Margin = New-Object Windows.Forms.Padding(0, 0, 0, 10) }))
    $boxes = foreach ($item in $items) {
        $text = $item.Label
        if (-not $removing -and (Test-Installed $item)) { $text += '  (già configurato)' }
        $box = New-Object Windows.Forms.CheckBox -Property @{ Text = $text; Tag = $item.Name; AutoSize = $true; Checked = -not $removing; Margin = New-Object Windows.Forms.Padding(0, 4, 0, 0) }
        $box.Font = New-Object Drawing.Font($form.Font, [Drawing.FontStyle]::Bold)
        $list.Controls.Add($box)
        $list.Controls.Add((New-Object Windows.Forms.Label -Property @{ Text = $item.Description; AutoSize = $true; ForeColor = [Drawing.Color]::DimGray; MaximumSize = New-Object Drawing.Size(460, 0); Margin = New-Object Windows.Forms.Padding(18, 0, 0, 6) }))
        $box
    }
    $buttons = New-Object Windows.Forms.FlowLayoutPanel -Property @{ FlowDirection = 'RightToLeft'; AutoSize = $true; Anchor = 'Right'; Margin = New-Object Windows.Forms.Padding(0, 10, 0, 0) }
    $ok = New-Object Windows.Forms.Button -Property @{ Text = if ($removing) { 'Rimuovi…' } else { 'Configura' }; DialogResult = 'OK'; AutoSize = $true }
    $cancel = New-Object Windows.Forms.Button -Property @{ Text = 'Annulla'; DialogResult = 'Cancel'; AutoSize = $true }
    $buttons.Controls.AddRange(@($cancel, $ok))
    $list.Controls.Add($buttons)
    $form.Controls.Add($list)
    $form.AcceptButton = $ok; $form.CancelButton = $cancel
    if ($form.ShowDialog() -ne 'OK') { return @() }
    @($boxes | Where-Object Checked | ForEach-Object { $_.Tag })
}

function Test-Installed($item) {
    try { [bool](& $item.Installed $item) } catch { $false }
}

if ($List) {
    $items = foreach ($c in $catalog) {
        [ordered]@{ name = $c.Name; label = $c.Label; description = $c.Description; installed = (Test-Installed $c); can_add = [bool]$c.Add }
    }
    # Only ASCII: the helper may read this through a console code page.
    $json = ConvertTo-Json -InputObject @($items) -Compress
    [regex]::Replace($json, '[^\x00-\x7f]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
    exit 0
}

$candidates = if ($Remove) { @($catalog | Where-Object { Test-Installed $_ }) } else { @($catalog | Where-Object Add) }
if (-not $candidates) { Write-Host $(if ($Remove) { 'Nothing of TIM Desk is set up on this PC.' } else { 'Nothing to set up.' }); exit 0 }

if ($Clients) {
    $unknown = @($Clients | Where-Object { $_ -notin $candidates.Name })
    if ($unknown) { throw "Not $(if ($Remove) { 'set up' } else { 'available' }): $($unknown -join ', '). Choose among: $($candidates.Name -join ', ')." }
    $chosen = @($candidates | Where-Object { $_.Name -in $Clients })
} else {
    $names = Select-Clients $candidates $Remove.IsPresent
    $chosen = @($candidates | Where-Object { $_.Name -in $names })
    if (-not $chosen) { Write-Host 'Nothing chosen, nothing changed.'; exit 0 }
    if ($Remove) {
        $list = ($chosen | ForEach-Object { "- $($_.Label)" }) -join "`n"
        $answer = [Windows.Forms.MessageBox]::Show("Rimuovo da questo PC:`n`n$list`n`nContinuo?", 'TIM Desk', 'YesNo', 'Question')
        if ($answer -ne 'Yes') { Write-Host 'Nothing removed.'; exit 0 }
    }
}

$failed = 0
foreach ($c in $chosen) {
    try { & $(if ($Remove) { $c.Remove } else { $c.Add }) $c }
    catch { Write-Warning "$($c.Label): $($_.Exception.Message)"; $failed++ }
}
if ($Remove) { Write-Host 'Kept: the configuration, the logs and the tim-desk-secrets volume.' }
exit $(if ($failed) { 1 } else { 0 })
