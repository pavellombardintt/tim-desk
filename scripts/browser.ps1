# Opens a link of the Desk in the browser of Configurazione > Personale > Browser della pagina: an App Paths name
# (chrome.exe, msedge.exe, firefox.exe) or the path of an .exe; empty, or not found, the Windows default browser. The
# setting is read at each opening, so a change on the page counts from the next link. Dot-sourced after pino.ps1, by
# scripts that define Say.
function Open-DeskLink([string]$Url, [string]$ConfigDir, [string]$Browser = '') {
    if (-not $Browser) {
        try { $Browser = [string](Get-Content -Raw -Encoding UTF8 (Join-Path $ConfigDir 'config.json') -ErrorAction Stop | ConvertFrom-Json).personal.browser }
        catch {}
        $Browser = $Browser.Trim()
    }
    $exe = $null
    if ($Browser -and (Test-Path -LiteralPath $Browser -PathType Leaf)) { $exe = $Browser }
    elseif ($Browser) {
        foreach ($root in 'HKCU:\SOFTWARE', 'HKLM:\SOFTWARE', 'HKLM:\SOFTWARE\WOW6432Node') {
            $k = Get-ItemProperty "$root\Microsoft\Windows\CurrentVersion\App Paths\$Browser" -ErrorAction SilentlyContinue
            if ($k -and $k.'(default)' -and (Test-Path $k.'(default)')) { $exe = $k.'(default)'.Trim('"'); break }
        }
        if (-not $exe) { Say "$Browser not found, using the default browser" 'warn' }
    }
    if ($exe) { Start-Process $exe -ArgumentList $Url }
    else { Start-Process $Url }
}
