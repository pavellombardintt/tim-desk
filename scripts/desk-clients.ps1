# Sets up the host's clients for TIM Desk. Run it yourself, never from the agent.
# Without parameters it shows a checklist of the clients it can set up, each with what it does; -Clients chooses
# without asking. Today it sets up the Start menu folder "TIM Desk":
#   Avvia TIM Desk    start-desk.ps1 in a minimized window: the Desk runs while it is open, closing it stops the Desk
#   Arresta TIM Desk  stop-desk.ps1: stops the Desk cleanly
#   Apri TIM Desk     open-desk.ps1: a new unlocked tab of the page, without restarting the Desk
# -Remove lists what is set up on this PC (also what the prototype's version set: TIM Desk browser profiles and their
# PAC, the git proxy towards the user lane, the kube context through the Desk), lets you tick what to remove and asks
# to confirm. It never touches the configuration, the logs or the tim-desk-secrets volume.
param([int]$PagePort = 8479, [int]$UserLanePort = 8481, [switch]$Remove, [string[]]$Clients)
$ErrorActionPreference = 'Stop'

$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\TIM Desk'
$data = Join-Path $env:LOCALAPPDATA 'tim-desk'
$profiles = Join-Path $data 'browsers'
$lane = "http://127.0.0.1:$UserLanePort"
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$menuShortcuts = 'Avvia TIM Desk', 'Arresta TIM Desk', 'Apri TIM Desk'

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
    Label = 'Proxy git per gli host TIM'
    Description = "Le voci http.<host>.proxy di git che mandano un host TIM alla corsia utente ($lane). Gli altri remote non le usano."
    Installed = { [bool](GitLaneKeys) }
    Add = $null
    Remove = { foreach ($key in GitLaneKeys) { git config --global --unset $key; Write-Host "git: $key removed" } }
})
$catalog.Add([pscustomobject]@{
    Name = 'kube'
    Label = 'Contesto kube attraverso il Desk'
    Description = "I contesti kubectl dell'utente tim-desk (per esempio tim-desk-collaudo), i loro cluster e l'utente tim-desk. Gli altri contesti restano."
    Installed = { [bool](KubeDeskContexts) -or (KubeHasDeskUser) }
    Add = $null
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
foreach ($dir in @(Get-ChildItem $profiles -Directory -ErrorAction SilentlyContinue)) {
    $browser = (Get-Culture).TextInfo.ToTitleCase($dir.Name)
    $catalog.Add([pscustomobject]@{
        Name = "browser-$($dir.Name)"
        Label = "Profilo TIM Desk di $browser"
        Description = "La sua cartella ($($dir.FullName)) e il collegamento ""TIM Desk - $browser"". I profili di tutti i giorni non sono mai stati toccati."
        Path = $dir.FullName
        Browser = $browser
        Installed = { $true }
        Add = $null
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
        if (-not $removing -and (& $item.Installed)) { $text += '  (già configurato)' }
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

$candidates = if ($Remove) { @($catalog | Where-Object { & $_.Installed }) } else { @($catalog | Where-Object Add) }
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
