# The only way of the tim-access scripts into the TIM network: one HTTP request to the agent lane of TIM Desk,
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
    # Shown to the user as the caller of a request waiting for a confirmation; a 'User-Agent' header replaces it.
    $req.UserAgent = "tim-access/$(Split-Path -Leaf $MyInvocation.PSCommandPath)"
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
            $req.ContentLength = $bytes.Length
            # Opened asynchronously: a request stream opened with GetRequestStream makes BeginGetResponse wait for
            # the answer in one blocking call, where Ctrl+C cannot reach it.
            $s = $req.EndGetRequestStream($req.BeginGetRequestStream($null, $null))
            $s.Write($bytes, 0, $bytes.Length); $s.Close()
        } elseif ($Method -notin 'GET', 'HEAD') {
            $req.ContentLength = 0
        }
        # Waited in short steps, not in one blocking GetResponse: Ctrl+C stops it, and the finally closes the
        # connection, so the Desk sees the caller gone and withdraws a confirmation still waiting.
        $pending = $req.BeginGetResponse($null, $null)
        $deadline = [DateTime]::UtcNow.AddMilliseconds($script:LaneTimeoutMs)
        try {
            while (-not $pending.AsyncWaitHandle.WaitOne(200)) {
                if ([DateTime]::UtcNow -gt $deadline) {
                    throw "tim-access: TIM Desk did not answer within $($script:LaneTimeoutMs / 1000) s: tell the user, do not retry on your own"
                }
            }
        } finally {
            if (-not $pending.IsCompleted) { $req.Abort() }
        }
        $resp = $req.EndGetResponse($pending)
    } catch [Net.WebException] {
        $resp = $_.Exception.Response
        if (-not $resp) {
            throw "tim-access: TIM Desk is off (nothing answers on $script:AgentLane): ask the user to start it (Start > TIM Desk > Avvia TIM Desk)"
        }
    }
    $respHeaders = @{}
    foreach ($k in $resp.Headers.AllKeys) { $respHeaders[$k] = $resp.Headers[$k] }
    $text = (New-Object IO.StreamReader($resp.GetResponseStream(), [Text.Encoding]::UTF8)).ReadToEnd()
    $status = [int]$resp.StatusCode
    $resp.Close()
    $verdict = $respHeaders['X-Desk-Verdict']
    if (-not $verdict) {
        throw "tim-access: $script:AgentLane answered without X-Desk-Verdict: it is not TIM Desk"
    }
    if ($verdict -notin 'allow', 'confirmed') {
        # The reason is the Desk's own text, in Italian as on its page.
        $reason = try { ($text | ConvertFrom-Json).reason } catch { $text }
        switch ($verdict) {
            'deny' { throw "tim-access: blocked: $reason" }
            'refused' { throw "tim-access: refused by the user: $reason" }
            'expired' { throw "tim-access: no confirmation within 2 minutes: $reason" }
            'offline' { throw "tim-access: offline: $reason" }
            default { throw "tim-access: verdict $verdict of the Desk: $reason" }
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
