# PROTOTYPE: builds the tim-desk image. Exports the Zscaler root CA from the Windows store into certs/ first.
$ErrorActionPreference = 'Stop'
$crt = Join-Path $PSScriptRoot 'certs\zscaler-root-ca.crt'
if (-not (Test-Path $crt)) {
    $c = Get-ChildItem Cert:\LocalMachine\Root | Where-Object { $_.Subject -match 'CN=Zscaler Root CA' } | Select-Object -First 1
    if (-not $c) { throw 'Zscaler Root CA not found in LocalMachine\Root' }
    $pem = "-----BEGIN CERTIFICATE-----`n" + [Convert]::ToBase64String($c.RawData, 'InsertLineBreaks') + "`n-----END CERTIFICATE-----`n"
    [IO.File]::WriteAllText($crt, $pem.Replace("`r`n", "`n"))
}
podman build -t tim-desk -f (Join-Path $PSScriptRoot 'Containerfile') $PSScriptRoot
