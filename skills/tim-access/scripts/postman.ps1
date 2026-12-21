# Reads a Postman export (collections and environments, v2.1 JSON files) on this PC: no network, read only, every
# secret masked. A secret is used through TIM Desk only: the user imports it on the page (the Desk secrets of the
# configuration, imported from Postman) and the request carries {{secret:NAME}}.
#   postman.ps1                     -> environments (keys, masked values) and every request (method, url, headers, body)
#   postman.ps1 -Match 'Mailbot'    -> only the requests whose path matches the regex
#   postman.ps1 -Folder <path>      -> that folder instead of the Postman folders of the TIM Desk configuration
param(
    [string]$Match = '.',
    [string[]]$Folder
)
if (-not $Folder) {
    $config = Join-Path $env:LOCALAPPDATA 'tim-desk\config.json'
    if (Test-Path $config) {
        $Folder = @((Get-Content $config -Raw -Encoding UTF8 | ConvertFrom-Json).personal.postman_folders | Where-Object { $_ })
    }
    if (-not $Folder) {
        throw "tim-access: no Postman folder: ask the user to export the collection and environments from Postman and write the folder in TIM Desk > Configurazione > Cartelle Postman (or pass -Folder)"
    }
}
$files = foreach ($f in $Folder) {
    if (-not (Test-Path $f)) { throw "tim-access: Postman folder $f not found: ask the user to export the collection and environments there" }
    Get-ChildItem $f -Filter '*.json' -File
}
$docs = foreach ($file in $files) {
    try { Get-Content $file.FullName -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Write-Warning "$($file.Name) is not JSON: skipped" }
}

function Find-Requests($items, $path) {
    foreach ($i in $items) {
        $p = if ($path) { "$path/$($i.name)" } else { $i.name }
        if ($i.item) { Find-Requests $i.item $p } else { [pscustomobject]@{ Path = $p; Item = $i } }
    }
}

# As v1, plus Authorization, Cookie and api-key headers: a value under a secret-looking key is only said to be there,
# unless it is a Postman variable.
$secretWords = 'secret|password|pwd|token|api[-_]?key|assertion|jwt|authorization|cookie'
$secretKey = "(?i)$secretWords"
function Mask($k, $v) {
    if ($k -match $secretKey -and "$v" -notmatch '^\{\{.*\}\}$') { if ("$v") { '<set>' } else { '<empty>' } } else { "$v" }
}
# In a JSON text, a query or a form body.
function Mask-Text($text) {
    $text = $text -replace "(?i)(`"[^`"]*($secretWords)[^`"]*`"\s*:\s*`")[^`"{]+", '$1<masked>'
    $text -replace "(?i)((^|[?&])[^=&]*($secretWords)[^=&]*=)[^&{]+", '$1<masked>'
}

foreach ($d in $docs | Where-Object { $_.values }) {
    "=== ENVIRONMENT $($d.name)"
    $d.values | ForEach-Object { "  $($_.key) = $(Mask $_.key $_.value)" }
}
foreach ($d in $docs | Where-Object { $_.item }) {
    "=== COLLECTION $($d.info.name)"
    $d.variable | Where-Object { $_.key } | ForEach-Object { "  variable $($_.key) = $(Mask $_.key $_.value)" }
    foreach ($r in Find-Requests $d.item '' | Where-Object { $_.Path -match $Match }) {
        $q = $r.Item.request
        $url = if ($q.url.raw) { $q.url.raw } else { "$($q.url)" }
        "  [$($r.Path)]"
        "      $($q.method) $(Mask-Text $url)"
        $q.header | Where-Object { $_.key } | ForEach-Object { "      H $($_.key): $(Mask $_.key $_.value)" }
        $q.body.urlencoded | Where-Object { $_.key } | ForEach-Object { "      F $($_.key) = $(Mask $_.key $_.value)$(if ($_.disabled) { ' (disabled)' })" }
        $q.body.formdata | Where-Object { $_.key } | ForEach-Object { "      F $($_.key) = $(Mask $_.key $_.value)$(if ($_.disabled) { ' (disabled)' })" }
        if ($q.body.raw) { "      raw: $(Mask-Text $q.body.raw)" }
        if ($q.auth) { "      auth: $($q.auth.type)" }
    }
}
