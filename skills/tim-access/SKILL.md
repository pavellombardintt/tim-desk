---
name: tim-access
description: "Reach the TIM network through the agent lane of TIM Desk (127.0.0.1:8480), with no VM: live calls to the Wonderful services and Kibana / Elasticsearch of collaudo (evo), produzione (green) only with the user's confirmation, every request decided by the Desk's guard. Use when a check needs TIM logs or a live TIM request and TIM Desk is running; other skills (trace-request, ...) build on its scripts."
---

TIM Desk is a container on this PC that holds the two TIM VPNs (the 1st and the 2nd level) and gcloud. The coding
agent reaches the TIM network only through its **agent lane**, `http://127.0.0.1:8480`, where the Desk's **guard**
decides on every request; these scripts are thin HTTP clients of it, with the interface of the `evo-access` (v1)
scripts, so a skill written for v1 moves here by changing the path. The guard and its host lists live in the Desk,
in the user's configuration: no script can bypass them.

## Rules

- Reach the TIM network **only** through these scripts, that is only through `127.0.0.1:8480`.
- Never `podman exec` (nor any other `podman` command), never `127.0.0.1:8479` (the user's page) or
  `127.0.0.1:8481` (the user's own lane), never `kubectl` or `gcloud` on the host, never `git push`.
- **Never retry** a refused request, nor go around it another way: tell the user the error as it is. A blocked request
  that the task truly needs is a question for the user; the hosts the guard knows change only in their
  Configurazione.
- The guard holds Kibana and Elasticsearch writes and every request to produzione (green) for the user's confirmation:
  until TIM Desk asks for confirmations, it answers them "serve una conferma …". Ask the user in chat first; never
  send green requests on your own.
- Give each live evo request a recognisable `transactionid` (e.g. `COPILOT-<topic>-<n>`) so it is easy to find in
  Kibana.
- Never send an `Authorization` to Kibana: its credential is the Desk's business.

## Scripts (`scripts/`)

| Script | Does | Returns |
| --- | --- | --- |
| `http.ps1 -Url -Method -Headers @{} [-Form @{} \| -Body -ContentType]` | one HTTP request through the agent lane, no redirects followed | `{Status, ElapsedMs, Headers, Body}` |
| `kib.ps1 -Path [-Method -Body] [-Es]` | the Kibana API of collaudo; with `-Es`, an Elasticsearch path through Kibana's console proxy; secrets in logged bodies masked | same object |
| `status.ps1` | the Desk, the 1st and 2nd level, the gcloud login, the hosts of collaudo and produzione the guard knows | text |

`Status = 0` with `Body = "ERR …"` means the Desk reached no way to the host (as v1 did for a request with no
answer).

## Errors

Every answer of the Desk carries `X-Desk-Verdict`; the scripts turn each refusal into one error, and never retry:

| Error | Means | Do |
| --- | --- | --- |
| `TIM Desk is off …` | nothing answers on `127.0.0.1:8480` | ask the user to start TIM Desk |
| `blocked: <reason>` | the guard denies it (unknown host, path not allowed, loopback, a confirmation not available yet) | tell the user; never work around it |
| `refused by the user: …` | the user said no to the confirmation | stop |
| `no confirmation within 2 minutes: …` | nobody answered the confirmation | tell the user |
| `offline: 2° livello giù: chiedi all'utente di ricollegarsi` (or 1°) | the level the host needs is down | ask the user to reconnect it (TIM Desk › Collegamento) |

The script's words are English; the reason after them is the Desk's own text, in Italian as on its page and in its
Registro.

`status.ps1` says when gcloud is not logged in or its login has expired: only the user can log in again, from
TIM Desk › Collegamento.

## Kibana on evo

- **What is where** (indices, `Evento.*` fields, KQL, saved objects): the `trace-request` skill. This skill only says
  how to reach Kibana; its host is the one `status.ps1` shows as "collaudo Kibana".
- Apigee logs `client_secret` and `subject_token` in clear in `Evento.body_req`; `kib.ps1` masks them, so read logs
  through it only.

Example: one transaction, through Elasticsearch.

```powershell
$q = '{"size":50,"sort":[{"@timestamp":"asc"}],"query":{"term":{"Evento.transaction_id.keyword":"<id>"}}}'
$r = & "$skill\scripts\kib.ps1" -Es -Method POST -Path 'fly.channel.business.application-*/_search' -Body $q
($r.Body | ConvertFrom-Json).hits.hits._source.Evento
```
