# PROTOTYPE: stores the 1st-level PSK (ServCo manual, §6.1) in %LOCALAPPDATA%\tim-desk\vpn1.psk, never echoed.
# Plain text on disk, readable by this Windows user only: the container needs it as it is.
$cfg = Join-Path $env:LOCALAPPDATA 'tim-desk'
New-Item -ItemType Directory -Force $cfg | Out-Null
$s = Read-Host -AsSecureString 'PSK del 1° livello'
$plain = [Net.NetworkCredential]::new('', $s).Password
$file = Join-Path $cfg 'vpn1.psk'
[IO.File]::WriteAllText($file, $plain)
icacls $file /inheritance:r /grant:r "${env:USERNAME}:(R,W)" | Out-Null
'PSK salvata.'
