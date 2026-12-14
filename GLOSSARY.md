# TIM Desk

A personal tool that gives one user, on their own PC, access to the TIM network without the Hyper-V VM, and lets
a coding agent use that access only within guarded limits.

## Language

### The network

**1st level**:
The first TIM VPN (IPsec with PSK and PingID OTP), under every other access. Page label: "1° livello".
_Avoid_: FortiClient VPN, vpn1

**2nd level**:
The second TIM VPN, on top of the 1st level, needed for GitLab, GKE and the Google consoles. Page label:
"2° livello".
_Avoid_: Ivanti (only in technical details and events), vpn2

### Lanes

**Agent lane**:
The way into the TIM network for the coding agent, where every request passes the guard. Page label:
"corsia agente".
_Avoid_: agent proxy

**User lane**:
The way into the TIM network for the user's own clients (git, Lens, kubectl, browser), with no guard and no
confirmations. Page label: "corsia utente".
_Avoid_: user proxy, free lane

**Lane token**:
The secret a client presents to use the user lane; the agent never reads it.
_Avoid_: proxy password

**Guard**:
The rules that decide whether an agent-lane request passes, is blocked, or needs a confirmation.
_Avoid_: allowlist, filter

**Confirmation**:
A user's yes or no, given on the page, to one agent-lane request the guard holds; no answer in 2 minutes means no.
Page label: "conferma".
_Avoid_: approval, prompt

### The page

**Transaction under review**:
The one transaction the page is showing, shared by every section and by the Desk chat, kept while the user moves
between sections. Page label: "transaction in esame".
_Avoid_: current TID, selected transaction

**Desk chat**:
A conversation with the agent on the page, tied to at most one transaction, able to do what the agent does in the
user's editor or terminal. Page label: "chat".
_Avoid_: assistant, bot

### Configuration

**Desk secret**:
A value the Desk uses on the user's or the agent's behalf and never shows back to anyone, once set; it can only be
replaced or removed. Page label: "segreto".
_Avoid_: credential, password

**Network secret**:
A Desk secret needed to bring up the 1st or the 2nd level, the same whatever host is called afterwards.
_Avoid_: VPN credentials

**Environment**:
A set of TIM hosts that share one value of each Desk secret: collaudo (evo) or produzione (green). Page label:
"ambiente".
_Avoid_: stage, profile

**Configuration**:
Everything the Desk needs that is not a Desk secret, visible and editable on the page. Page label:
"configurazione".
_Avoid_: settings, env

**Shared configuration**:
The part of the configuration that is the same for every colleague, and the only part passed from one colleague's
Desk to another's.
_Avoid_: defaults, template

**Personal configuration**:
The part of the configuration that belongs to one user: who they are, their folders, their preferences.
_Avoid_: user settings

### Clients

**TIM Desk profile**:
A browser profile dedicated to the TIM network, separate from the user's everyday profiles, that sends its traffic
to the user lane.
_Avoid_: TIM browser, proxy profile
