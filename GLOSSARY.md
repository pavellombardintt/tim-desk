# TIM Desk

A personal tool that gives one user, on their own PC, access to the TIM network without the Hyper-V VM, and lets
a coding agent use that access only within guarded limits.

## Language

### The network

**1st level**:
The first TIM VPN (IPsec with PSK and PingID OTP), under every other access. Page label: "1° livello" / "1st level".
_Avoid_: FortiClient VPN, vpn1

**2nd level**:
The second TIM VPN, on top of the 1st level, needed for GitLab, GKE and the Google consoles. Page label:
"2° livello" / "2nd level".
_Avoid_: Ivanti (only in technical details and events), vpn2

**Drop**:
The 1st level, the 2nd level or the gcloud login going down without the user asking for it: closed by the gateway,
lost while the PC sleeps, expired. Page label: "caduta" / "drop".
_Avoid_: disconnection (that is the user's own Scollega or Arresta), outage, timeout

**Connect**:
Bringing up, on the user's request, the 1st level, the 2nd level and the gcloud login, one step at a time, asking
only for what cannot be saved (the OTPs, the gcloud code). Page label: "Connetti" / "Connect".
_Avoid_: login on its own (each level has its own), dial

**Close**:
Taking down, on the user's request, everything the Desk holds: the gcloud login, then the 2nd level, then the 1st,
with the Desk left running. Page label: "Scollega tutto" / "Disconnect all".
_Avoid_: disconnect (allowed only as the English page label), stop (that is Arresta, which stops the whole Desk)

**Close a step**:
Taking down, on the user's request, one of the 1st level, the 2nd level or the gcloud login, together with what
cannot stay up without it (the 2nd level on the 1st). Closing the gcloud login is a real logout: coming back needs a
new Google link and code. Page label: "Scollega" / "Disconnect", on that step.
_Avoid_: disconnect a level (outside the English page label), logout on its own

**Reconnect**:
Bringing back up, on the user's request, what dropped (a level, or the gcloud login once expired), asking only for
what cannot be saved (the OTPs, the gcloud code); the Desk never does it on its own. Page label: "Ricollega" /
"Reconnect".
_Avoid_: retry, auto-reconnect

### Lanes

**Agent lane**:
The way into the TIM network for the coding agent, where every request passes the guard. Page label:
"corsia agente" / "agent lane".
_Avoid_: agent proxy

**User lane**:
The way into the TIM network for the user's own clients (git, Lens, kubectl, browser), with no guard and no
confirmations. Page label: "corsia utente" / "user lane".
_Avoid_: user proxy, free lane

**Guard**:
The rules that decide whether an agent-lane request passes, is blocked, or needs a confirmation. Page label:
"guardia" / "guard".
_Avoid_: allowlist, filter

**Confirmation**:
A user's yes or no, given on the page, to one agent-lane request the guard holds; no answer in 2 minutes means no.
Page label: "conferma" / "confirmation" (section "Conferme" / "Confirmations").
_Avoid_: approval, prompt

### The page

**Activity**:
The Desk's own record of what happened: its events, the agent lane's requests, the user lane's connections and the
calls sent from the page. Page label: "Registro" / "Activity".
_Avoid_: log (pino logs and the levels log are other things), history (that is the call history)

**Levels log**:
What the programs that bring up the 1st level, the 2nd level and the gcloud login (strongSwan, openconnect, gcloud)
write while they run, shown next to the steps of the connection. Page label: "Log dei programmi" / "Program output".
_Avoid_: Activity, VPN log

**Page key**:
What lets a browser use the page and everything behind it (secrets, configuration, confirmations); the user's
browser gets it by opening the page from the Start menu, the tool-dashboard or a notification, the agent never
holds it. Page label: "chiave della pagina" / "page key".
_Avoid_: lane token, page password, login

**Status lights**:
The always-visible signs of whether the container, the 1st level, the 2nd level, the gcloud login and the proxy are
up, connecting, dropped or expired. Page label: "Stato" / "Status".
_Avoid_: indicators, health, semaphore, spie (the old page label)

**Transaction under review**:
The one transaction the page is showing, shared by every section and by the Desk chat, kept while the user moves
between sections. Page label: "transaction in esame" / "transaction under review".
_Avoid_: current TID, selected transaction

**Transaction path**:
The records one transaction left in the logs, in order: the API gateway, every BFF it reached, every provider call
and its attempts. Page label: "percorso" / "transaction path".
_Avoid_: timeline, trace, cronologia (that is the call history)

**Desk chat**:
A conversation with the agent on the page, tied to at most one transaction, for diagnosis only: it looks at the
logs, the TIM services, Kubernetes and the code at the deployed version, and changes nothing without the user's
confirmation; fixing goes on after a hand-over. Meant for developers and for application maintenance alike. Page
label: "chat" / "chat".
_Avoid_: assistant, bot

**Hand-over**:
Moving a Desk chat, with what it found, to an agent on the user's local copy of the repo, which has the usual coding
tools: either the same conversation goes on there, or that agent gets a report of it. Page label: "Continua in
locale" / "Continue locally".
_Avoid_: local session (session on its own is taken), export, Continua in VS Code

**Call**:
One HTTP request the user prepares and sends from the page to a TIM service, as they would from Postman; sending
it is the user's own action. Page label: "chiamata" / "call" (section "Chiamate" / "Calls").
_Avoid_: request (taken by the requests the agent sends and by the customer requests of the Wonderful services),
Postman request

**Postman environment**:
A named set of variables, kept in a Postman environment file, that calls are resolved against; several of them can
lead to hosts of the same environment (EVO and EVO Direct are both collaudo). Page label: "variabili d'ambiente" /
"Postman environment".
_Avoid_: environment on its own (that is collaudo or produzione), variable set

**Call history**:
The record of every call sent from the page, with what actually left and what came back, kept for a limited time.
Page label: "cronologia" / "call history".
_Avoid_: call log, Activity (that is the Desk's own record of everything)

**Login sequence**:
A named, ordered set of calls that logs a bot in and leaves its token in a variable (Mailbot, DCC, …). Page label:
"sequenza di login" / "login sequence".
_Avoid_: auth flow, login script

**Login session**:
The token a login sequence left for one Postman environment, until it expires or the sequence runs again. Page
label: "login" / "login session" (as in "Login Mailbot · EVO · scade fra 14:32").
_Avoid_: session on its own (the 1st and 2nd level have sessions too), token on its own, Session Token (a variable
name)

### The services

**Deployed version**:
The version of a BFF that wrote a record in the logs, as the record itself tells it; the code that explains the
record is the code of that version, not of the one running now, which may have changed since. Page label: "versione
deployata" / "deployed version".
_Avoid_: current version, release, build, image (only what carries it)

### Configuration

**Desk secret**:
A value the Desk uses on the user's or the agent's behalf and never shows to the agent; only the user sees it, on the
page. Page label: "segreto" / "secret".
_Avoid_: credential, password

**Network secret**:
A Desk secret needed to bring up the 1st or the 2nd level, the same whatever host is called afterwards. Page label:
"segreto di rete" / "network secret".
_Avoid_: VPN credentials

**Secret placeholder**:
`{{secret:NAME}}`, written by the agent where a Desk secret goes; the Desk fills in the value of the destination
host's environment, and puts it back in place of that value in everything going to the agent or into the Activity.
Page label: "segnaposto" / "placeholder".
_Avoid_: variable (that is Postman's), token

**Environment**:
A set of TIM hosts that share one value of each Desk secret: collaudo (evo) or produzione (green). Page label:
"ambiente" / "environment".
_Avoid_: stage, profile

**Configuration**:
Everything the Desk needs that is not a Desk secret, visible and editable on the page. Page label:
"configurazione" / "configuration" (section "Configurazione" / "Configuration").
_Avoid_: settings, env

**Shared configuration**:
The part of the configuration that is the same for every colleague, and the only part passed from one colleague's
Desk to another's. Page label: "configurazione condivisa" / "shared configuration".
_Avoid_: defaults, template

**Personal configuration**:
The part of the configuration that belongs to one user: who they are, their folders, their preferences. Page label:
"configurazione personale" / "personal configuration".
_Avoid_: user settings

**Guided setup**:
The page's walk through what the Desk needs, one step at a time, with a check wherever one can be made, ending on
Connection with both levels up; it opens on a first start until completed, and again when mandatory data goes
missing. Page label: "configurazione guidata" / "guided setup".
_Avoid_: wizard, onboarding

### Clients

**TIM Desk profile**:
A browser profile dedicated to the TIM network, separate from the user's everyday profiles, that sends its traffic
to the user lane. Page label: "profilo TIM Desk" / "TIM Desk profile".
_Avoid_: TIM browser, proxy profile
