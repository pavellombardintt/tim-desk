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

### Clients

**TIM Desk profile**:
A browser profile dedicated to the TIM network, separate from the user's everyday profiles, that sends its traffic
to the user lane.
_Avoid_: TIM browser, proxy profile
