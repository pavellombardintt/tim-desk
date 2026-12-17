# The exec credential plugin of the tim-desk kube contexts, set by desk-clients.ps1: kubectl and Lens run it for a
# token. It asks TIM Desk's user lane for the gcloud token, as an ExecCredential (client.authentication.k8s.io/v1).
param([int]$UserLanePort = 8481)
$ErrorActionPreference = 'Stop'
$wc = New-Object System.Net.WebClient
$wc.Proxy = $null  # the Desk is on loopback: never through the system proxy
$wc.Encoding = [Text.Encoding]::UTF8
$wc.Headers['User-Agent'] = 'tim-desk-kube-token'
try {
    [Console]::Out.Write($wc.DownloadString("http://127.0.0.1:$UserLanePort/kube/token"))
} catch [Net.WebException] {
    $why = $_.Exception.Message
    if ($_.Exception.Response) { $why = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd().Trim() }
    [Console]::Error.WriteLine("TIM Desk non ha dato il token gcloud: $why")
    exit 1
}
