# Log lines in the pino JSON shape that the tool-dashboard formats, as TIM Release Desk and the ticket board write
# them. Dot-source it: . (Join-Path $PSScriptRoot 'pino.ps1')
$PinoLevels = @{ debug = 20; info = 30; warn = 40; error = 50 }

function Write-Pino {
    param([string]$Name, [string]$Msg, [string]$Level = 'info', [string]$Path)
    $entry = [ordered]@{
        level = $PinoLevels[$Level]
        time = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        pid = $PID
        hostname = $env:COMPUTERNAME
        name = $Name
        msg = $Msg
    }
    # Only ASCII: Windows PowerShell writes redirected output in the console code page, the dashboard reads UTF-8.
    $line = [regex]::Replace(($entry | ConvertTo-Json -Compress), '[^\x00-\x7f]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
    if ($Path) { Add-Content -Path $Path -Value $line -Encoding ASCII } else { Write-Output $line }
}
