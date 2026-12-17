# The only way of the evo-access-v2 scripts into the TIM network: one HTTP request to the agent lane of TIM Desk,
# 127.0.0.1:8480, where the Desk's guard decides. One error per verdict of the Desk, and never a retry: the user
# decides what happens next.

$script:AgentLane = 'http://127.0.0.1:8480'
# A held request waits up to 2 minutes for the user's confirmation, then the call itself takes its time.
$script:LaneTimeoutMs = 240000

# Returns {Status, ElapsedMs, Headers, Body}, as the v1 scripts did; throws when the Desk refuses or is off.
function Invoke-DeskLane {
    param(
        [Parameter(Mandatory)][string]$Path,
        [string]$Method = 'GET',
        [hashtable]$Headers = @{},
        [string]$Body = $null,
        [string]$ContentType = 'application/json'
    )
    $req = [Net.HttpWebRequest]::Create("$script:AgentLane$Path")
    $req.Method = $Method
    $req.Proxy = $null
    $req.KeepAlive = $false
    $req.Timeout = $script:LaneTimeoutMs
    $req.ReadWriteTimeout = $script:LaneTimeoutMs
    $req.AllowAutoRedirect = $false
    foreach ($h in $Headers.GetEnumerator()) {
        switch ($h.Key) {
            'Accept' { $req.Accept = $h.Value }
            'User-Agent' { $req.UserAgent = $h.Value }
            'Content-Type' { $ContentType = $h.Value }
            default { $req.Headers[$h.Key] = [string]$h.Value }
        }
    }
    $sw = [Diagnostics.Stopwatch]::StartNew()
    try {
        if ($Body) {
            $req.ContentType = $ContentType
            $bytes = [Text.Encoding]::UTF8.GetBytes($Body)
            $s = $req.GetRequestStream(); $s.Write($bytes, 0, $bytes.Length); $s.Close()
        } elseif ($Method -notin 'GET', 'HEAD') {
            $req.ContentLength = 0
        }
        $resp = $req.GetResponse()
    } catch [Net.WebException] {
        $resp = $_.Exception.Response
        if (-not $resp) {
            if ($_.Exception.Status -eq [Net.WebExceptionStatus]::Timeout) {
                throw "evo-access-v2: TIM Desk non ha risposto in $($script:LaneTimeoutMs / 1000) s: dillo all'utente, non riprovare da solo"
            }
            throw "evo-access-v2: TIM Desk spento (nessuna risposta su $script:AgentLane): chiedi all'utente di avviarlo (Start > TIM Desk > Avvia TIM Desk)"
        }
    }
    $respHeaders = @{}
    foreach ($k in $resp.Headers.AllKeys) { $respHeaders[$k] = $resp.Headers[$k] }
    $text = (New-Object IO.StreamReader($resp.GetResponseStream(), [Text.Encoding]::UTF8)).ReadToEnd()
    $status = [int]$resp.StatusCode
    $resp.Close()
    $verdict = $respHeaders['X-Desk-Verdict']
    if (-not $verdict) {
        throw "evo-access-v2: $script:AgentLane ha risposto senza X-Desk-Verdict: non è TIM Desk"
    }
    if ($verdict -notin 'allow', 'confirmed') {
        $reason = try { ($text | ConvertFrom-Json).reason } catch { $text }
        switch ($verdict) {
            'deny' { throw "evo-access-v2: bloccata: $reason" }
            'refused' { throw "evo-access-v2: rifiutata dall'utente: $reason" }
            'expired' { throw "evo-access-v2: nessuna conferma in 2 minuti: $reason" }
            'offline' { throw "evo-access-v2: offline: $reason" }
            default { throw "evo-access-v2: verdetto $verdict del Desk: $reason" }
        }
    }
    if ($respHeaders['X-Desk-Unreachable']) {
        # The Desk reached no exit towards the host: the v1 shape of a request that got no answer.
        return [pscustomobject]@{ Status = 0; ElapsedMs = $sw.ElapsedMilliseconds; Headers = @{}; Body = "ERR $($text.Trim())" }
    }
    [pscustomobject]@{ Status = $status; ElapsedMs = $sw.ElapsedMilliseconds; Headers = $respHeaders; Body = $text }
}

# What the Desk says about itself: the container, the levels, gcloud and the hosts of the environments.
function Get-DeskStatus {
    (Invoke-DeskLane -Path '/status').Body | ConvertFrom-Json
}
