# Manual checks on the TIM network

What the tests cannot cover: the real strongSwan, openconnect and gcloud inside the container. Run these by hand on
the TIM network after a change to `tim_desk/levels.py`, `container/` or the `Containerfile`, with the image rebuilt
(`scripts\build.ps1`) and the Desk started from **Avvia TIM Desk**. Write the date and the outcome in the issue or
pull request. Logs: the Desk window (or the tool-dashboard log), lines with `swanctl:`, `openconnect:` and `gcloud:`;
inside the container, `/var/log/charon.log`.

## Collegamento (issue #6)

1. **First start without the PSK**: with `PSK_1_LIVELLO` deleted in Configurazione, Connetti asks the PSK first, then
   the OTP of the 1st level. The secret shows "impostato il …" afterwards.
2. **1st level**: a right OTP brings it up; the light is green with "su da …" and the address. The Registro has
   "1° livello su (…)" and "PAC aziendale scaricato" (with **URL del PAC** set).
3. **XAuth rejected**: with the VM `TIM` connected (or a wrong OTP), Connetti stops at the first rejection with
   "Il 1° livello ha rifiutato il login: OTP sbagliata, oppure il tuo utente è già collegato da un'altra parte (per
   esempio con FortiClient)." In `/var/log/charon.log` there is one XAuth attempt only; the VM stays connected.
4. **2nd level with the saved password**: only the OTP is asked; the light goes green; the Registro says
   "2° livello su (Ivanti)". GitLab answers from the container
   (`podman exec tim-desk curl -sSI https://<GitLab TIM>`). `podman exec tim-desk ip route show table 220` shows
   `mtu 1300 advmss 1260` on the default route; **Log dei programmi** on Collegamento has the `swanctl:` and
   `openconnect:` lines of both logins.
5. **Rejected password**: change `PASSWORD_2_LIVELLO` to a wrong value, Connetti: the 2nd level asks the password
   and a new OTP, the Registro says "2° livello: password rifiutata", the secret shows the last rejection. With the
   right password the 2nd level comes up and the secret is "cambiato".
6. **Wrong OTP on the 2nd level**: only a new OTP is asked; the password is not asked again.
7. **Orphan session**: kill the container hard (`podman kill tim-desk`), start the Desk again, Connetti: the 2nd
   level comes up and the Registro says "2° livello: uccisa la sessione rimasta sul server (aperta … fa, da …)".
8. **gcloud**: the link opens Google's login; the code brings gcloud up with the account shown. With **Salta**
   gcloud stays "non collegato" and both levels stay up.
9. **Scollega tutto**: gcloud logs off and the 2nd level goes down, then the 1st; the Registro says
   "2° livello giù (Scollega)", "gcloud: logout (Scollega)", "1° livello giù (Scollega)" (the first two in either
   order). `podman exec tim-desk gcloud auth list` shows no account. The Ivanti portal (or the next Connetti, which
   must not report "Session limit reached") shows no session left.
10. **Scollega on one step**: on the 2nd level, only the 2nd goes down, gcloud says "in attesa del 2° livello" and
    Connetti asks only the 2nd level OTP. On the 1st level, the 2nd goes down with it and gcloud stays logged in. On
    gcloud with the 1st level down, the Registro says "credenziali cancellate solo nel Desk: revoca non arrivata a
    Google" and `gcloud auth list` shows no account.
11. **Arresta**: with both levels and gcloud up, **Arresta TIM Desk**: the container stops within 30 s, the log shows
    `gcloud auth revoke` and the openconnect logoff before the 1st level closes, and the next Connetti does not meet
    "Session limit reached".

## Configurazione guidata (issue #21)

1. **Gateway that does not resolve**: in the guided setup, with a wrong 1st level gateway (for example a typo),
   Continua on **1° livello** says "Verifica del 1° livello non riuscita: il nome … non si risolve" and shows no OTP
   field. With the right gateway the OTP field appears and the level comes up.
2. **Server not answering on 443**: with the 1st level up and a wrong 2nd level server (an address that does not
   answer), Continua on **2° livello** says "… non risponde sulla porta 443" and shows no OTP field. With the right
   server and no pin saved, the step shows the server's `pin-sha256:…`: it must be the one openconnect reports for
   the same server (`openconnect --protocol=pulse <server>` through the 1st level prints it when it refuses the
   certificate). **Conferma il certificato** saves it and the password and OTP fields appear.
3. **Rejection on the spot**: a wrong OTP on the 1st level (or the VM `TIM` connected) keeps the setup on the step
   with the XAuth message, an empty OTP field and **Riprova**; a right OTP then brings the level up without a new
   free check.
4. **Kibana**: Kibana collaudo with the right API key passes (the secret's last use is set); with a wrong key it says
   "rifiutato" (401). Its certificate is not verified (as in the VM): no "certificate" error ever shows.
5. **Da rifare**: with both levels up, Indietro to the PSK, cambia, Continua: the 1° livello step says the check
   must be redone; Continua closes the 2nd and the 1st level (Registro: "… giù (dati cambiati)") and asks a new OTP.

## User lane and clients (issue #13)

With the image rebuilt, the Client group filled (GitLab host, `collaudo=<project>/<location>/<cluster>`), the Desk
started from **Avvia TIM Desk** after that, both levels and gcloud up. In Configurazione › Client sull'host the list
comes from the host (the wrapper's window shows `host-helper` lines).

1. **Client sull'host**: tick git, kube and the browsers, **Configura**: the messages come back, the Registro has
   "Client configurati sull'host: …". `git config --global --get-regexp proxy` shows only
   `http.https://<GitLab>/.proxy http://127.0.0.1:8481`; `kubectl config get-contexts` shows `tim-desk-collaudo`.
2. **git**: `git fetch` and `git push --dry-run` on a repo of the TIM GitLab work; a GitHub remote still goes
   direct (nothing in the Registro with the **corsia utente** filter on).
3. **Lens**: with `tim-desk-collaudo`, the views of an evo namespace, a pod's logs, a shell and a port-forward
   work. `kubectl --context tim-desk-collaudo -n <evo namespace> get pods` too. With gcloud not logged in, kubectl
   says "TIM Desk non ha dato il token gcloud: …".
4. **Edge, Desk on**: **TIM Desk - Edge** opens Kibana evo and GitLab; an internet site works; the everyday Edge is
   unchanged (`edge://net-internals/#proxy` there still shows the system's settings).
5. **Edge, Desk off**: Kibana and GitLab give a proxy error at once; internet sites still work.
6. **Level down**: with only the 1st level up (Scollega, then Connetti and stop at the 2nd level OTP), GitLab in
   the TIM Desk profile answers "TIM Desk: 2° livello giù" (curl through `-x http://127.0.0.1:8481` shows the 503).
7. **407**: a host the PAC sends to a corporate proxy that asks for credentials gives a 502 with the explanation,
   no login dialog.
8. **Rigenera**: after Rigenera in Configurazione, Client sull'host still answers within a few seconds (the helper
   reads the new key).
9. **Rimuovi…**: removing the browser profiles and kube from the page leaves the everyday profiles and the other
   kube contexts as they were; Configurazione and secrets stay.

## Agent lane and tim-access (issue #7)

With the image rebuilt, the hosts of collaudo filled in Configurazione (the evo Wonderful services with their path
prefixes) with its Kibana host, the Desk started, both levels up, and `skills` set up from Client sull'host. The VM
`TIM` stays off: the 1st level takes one session per user.

1. **status**: `status.ps1` of `~\.copilot\skills\tim-access` lists the Desk up, both levels with since when and
   gcloud, and the hosts of collaudo and produzione.
2. **evo call**: `http.ps1 -Url https://<wf-* evo host>/<path> -Headers @{ transactionid = 'COPILOT-check-1' }` gets
   the service's answer; the Registro, under **corsia agente**, has the row with `allow` and the status, no body.
3. **Refusals**: `http.ps1` to a host not in the configuration says "blocked: … non è un host di collaudo né di
   produzione …"; to `https://127.0.0.1:8479/` "blocked: … il PC o il container stesso …". A refused `POST` with a
   large body still gets its 403
   (no "connection closed" from .NET).
4. **Level down**: with only the 1st level up, a host under the 2nd level's domains says
   "offline: 2° livello giù: chiedi all'utente di ricollegarsi", at once.
5. **Desk off**: with the Desk stopped, every script says "TIM Desk is off …" at once.
6. **v1 untouched**: `~\.copilot\skills\evo-access` is as it was.

## Desk secrets on the agent lane (issue #8)

As above, with `KIBANA_API_KEY` set for collaudo.

1. **Kibana credential**: `kib.ps1 -Path /api/status` answers 200 with no credential in the script; the secret shows
   "ultimo uso". `http.ps1` to the same URL with `-Headers @{ Authorization = 'Basic eA==' }` still answers 200 and
   the Registro has "Corsia agente: Authorization verso Kibana collaudo sostituito …". With a wrong key, the answer
   is 401 and the secret shows "ultimo rifiuto".
2. **Masks in Kibana**: `kib.ps1 -Es -Method POST -Path '<Apigee index>/_search'` on a transaction of a bot login:
   `Evento.body_req` shows `client_secret=***` (or `{{secret:NAME}}` for a client secret saved in the Desk) and
   `subject_token=***`; no secret value in the Registro.
3. **Importa da Postman**: in Configurazione › Segreti › Importa da Postman, the collection and environments exported
   from Postman list their secret fields with the value hidden; ticking the Mailbot `client_secret` with name
   `CLIENT_SECRET_MAILBOT` and environment collaudo saves it ("Segreto CLIENT_SECRET_MAILBOT impostato per
   collaudo"); nothing of the files stays in the Desk.
4. **Placeholder**: the Mailbot *Client Credentials* request with
   `http.ps1 -Method POST -Form @{ client_secret = '{{secret:<its secret>}}'; … }` answers 200 with
   `"access_token":"***"`; with a name that has no value, "blocked: {{secret:…}}: … non ha un valore per collaudo" and a
   Registro row "segnaposto … senza valore per collaudo".
5. **postman.ps1**: with the **Cartelle Postman** set, `postman.ps1 -Match Mailbot` lists the requests with
   `client_secret = <set>`, and works with the 1st level down.

## Confirmations (issue #9)

As above, with `PASSWORD_TIM` set for produzione and the page open on Registro.

1. **Held**: `kib.ps1 -Method POST -Path /api/saved_objects/_find` (a write for the guard) does not return; Registro
   shows a notice with the sentence, the technical line, the expiry counting down and **Vai alle conferme**; the
   navigation shows Conferme with 1. A second held request turns the notice into "2 richieste dell'agente aspettano
   la tua conferma".
2. **Sì**: in Conferme the bar goes from green to red; **dettagli** shows the headers (no clear `Authorization`), the
   guard's rule, the body and `tim-access/kib.ps1` as caller. Sì: the script gets Kibana's answer, the row moves to
   Decise with "Sì" and "confirmed · <status>".
3. **No** and **expiry**: No makes the script say "refused by the user: …"; leaving one 2 minutes makes it say "no
   confirmation within 2 minutes: …", and the row says "scaduta senza risposta".
4. **Withdrawn**: a held `http.ps1` stopped with Ctrl+C closes its confirmation as "ritirata dall'agente" at once.
5. **Green**: `http.ps1 -Method POST -Url https://<green Kibana>/internal/search/es -Headers @{ 'x-elastic-internal-origin' = 'kibana'; 'elastic-api-version' = '1' } -Body '<query>'`
   asks "L'agente vuole cercare nei log di produzione, su Kibana green"; `GET /api/status` on it asks as a write.
6. **Already closed**: opening `#/conferme/<id>` of a decided one says "Questa conferma è già chiusa"; after
   restarting the Desk, "Il Desk non conosce questa conferma".

## Toasts (issue #10)

As in Confirmations, with the Desk started from **Avvia TIM Desk** (the wrapper's window shows `notifier` lines).

1. **Toast**: a held `kib.ps1 -Method POST -Path /api/saved_objects/_find` raises a toast under "TIM Desk" with
   "L'agente aspetta la tua conferma", the sentence and the technical line, also with the page minimised.
2. **Click, browser closed**: with every window of the page's browser closed (the Windows default one, with
   **Browser della pagina** empty), wait for the popup to go, then click the toast in the notification centre: the
   browser opens on Conferme with that confirmation, already unlocked, and no PowerShell or terminal window shows.
   With **Browser della pagina** set to another browser (for example `chrome.exe`), the next click opens that one.
3. **Resolved**: Sì or No on the page removes the toast from the notification centre at once.
4. **Expiry**: a confirmation left 2 minutes leaves no toast behind; a toast clicked after its confirmation closed
   opens the page on "Questa conferma è già chiusa".
5. **Desk off**: **Arresta TIM Desk** with a toast up removes it, and no `notifier` process is left
   (`Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | ? CommandLine -like '*notifier.ps1*'`).
6. **Rigenera**: after Rigenera in Configurazione, a new held request still raises a toast within a few seconds.

## Chiamate (issue #15)

What the fake postman-runtime of the tests cannot show: node and `postman-runtime` in the image, the `wf-configs`
scripts, the folders mounted by the wrapper. With the image rebuilt, **Cartelle Postman** set to the
`postman-collections` folder of `wf-configs` before starting the Desk, both levels up, and the Desk secrets of the
Mailbot client imported (Importa da Postman) for collaudo.

1. **Folders**: Chiamate lists the `Wonderful` collection and the EVO, EVO Direct, GREEN, GREEN Direct and LOCAL
   environments; no folder is listed as "il Desk non vede". A folder added to the configuration after the start is
   listed as not seen until a restart.
2. **Login with scripts**: with EVO, Login › *Client Credentials* of Mailbot answers 200; Console shows the
   collection's line "… - transactionID <24 hex>" and the test script's "access_token saved in "Subject Token"";
   Variabili shows `Subject Token` changed; the header shows that transaction id as the transaction under review,
   with "collaudo". **Valori correnti** shows `Subject Token` as `***` and, with the eye, the token; the EVO
   environment file in `wf-configs` is unchanged (`git status` clean).
3. **Desk secret**: Inviata shows `client_secret={{secret:<its secret>}}` and the eye the real value; the secret
   shows "ultimo uso". With the secret deleted, the call leaves with the value of the environment file.
4. **A call with the token**: a call of the collection that uses `{{Subject Token}}` as Bearer answers 200; Inviata
   shows `Authorization: Bearer ***`.
5. **Green**: with GREEN, the URL under the editor shows the red **produzione** badge; Invia sends at once, with no
   confirmation.
6. **Save**: change a query parameter of a call, **Salva**: `git diff` in `wf-configs` shows only that line, with
   the file's line ends. Edit the same file in an editor: the tree on the page reloads within a few seconds.
7. **Cronologia and Registro**: every send is in Cronologia, filtered by its transaction id, by `/token` and by
   `2xx`; the Registro, under **chiamate**, has one row per send with a **cronologia** link that opens it; under
   **corsia utente** the connections show the client `Postman`.
8. **Script error**: a call whose test script throws shows the error and its console; the send is still in
   Cronologia.

## Transaction (issue #18)

What the fake Kibanas of the tests cannot show: the real Kibanas through the user lane, their indices and fields, and
the page in the browser. With both levels up, `KIBANA_API_KEY` (collaudo) and `PASSWORD_TIM` (produzione) set and
the Kibana hosts in Configurazione. Checked on 2026-12-21: Discover's `POST /internal/search/es` answers on evo
(Kibana 7.17, `hits.total` a number) with the same body as green.

1. **From a call**: send a wf-* call with a `transactionid` from Chiamate; Transaction shows "in arrivo" and, within
   a minute, the gateway, the BFF and its provider calls; the window is "± 5 minuti dall'ora"; the strip "Chiamate di
   questa transaction" opens the send in Cronologia.
2. **Rows**: a provider call retried shows one row per attempt; a failed one is red and the first is highlighted.
   A click opens the fields without bodies; **Mostra i corpi** shows the bodies and the headers with
   `Authorization` and `sessionjwt` as `***`; opening another record's bodies closes the first.
3. **Trova**: a line number and ± 15 minutes list the gateway's calls (time, proxy, status); **Scegli** puts one in
   the header and loads its path.
4. **Green**: Produzione shows the red badge and a path from green with no confirmation; the Registro has the user
   lane's connections to green Kibana, no agent lane row.
5. **Nothing found**: an unknown id in the last 24 hours offers **Allarga a ultimi 7 giorni**.
6. **Copia riepilogo**: the text pasted in an editor has one line per row and no body.
