# PROTOTYPE: kubectl / Lens exec credential plugin. Asks TIM Desk's user lane for the gcloud user token, as an
# ExecCredential (client.authentication.k8s.io/v1).
$ErrorActionPreference = 'Stop'
try {
    $wc = New-Object System.Net.WebClient
    $wc.Proxy = $null
    [Console]::Out.Write($wc.DownloadString('http://127.0.0.1:8481/kube/token'))
} catch {
    [Console]::Error.WriteLine("TIM Desk: no gcloud token ($($_.Exception.Message)). Is the Desk up, with gcloud logged in?")
    exit 1
}
