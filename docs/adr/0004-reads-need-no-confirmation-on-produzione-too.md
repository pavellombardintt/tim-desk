# Reads need no confirmation, on produzione too

Until now every request of the agent to produzione waited for a confirmation, reads included. Now the agent reads
collaudo and produzione alike with no confirmation, and a confirmation is asked only before a request that could
change something: the agent works under the organisation's Copilot subscription, the colleagues who use the Desk are
allowed to see produzione, and the microservices already mask sensitive data when they write their logs. What counts
as a read stays narrow, and the rest is decided by the guard as follows:

| | No confirmation | Confirmation | Never |
|---|---|---|---|
| Kubernetes, collaudo and produzione | the reads of ADR 0003 | | everything else |
| Kibana, collaudo and produzione | the Discover search APIs, even as `POST` | everything else | |
| Services of collaudo | local agent: every method; Desk chat: `GET`, `HEAD` | Desk chat: other methods | |
| Services of produzione | `GET`, `HEAD` | other methods | |
| GitLab | reading the enabled repos | | everything else |

The Desk chat changes nothing without the user's confirmation, so it is held tighter than a local agent on the
services of collaudo. The guard tells the two apart by an identity the Desk gives the Desk chat's MCP connection when
it starts it.

## Considered options

- **A confirmation for every request to produzione** (v1 and the first version of the spec): it slows every diagnosis
  down for data the user is allowed to see anyway.
- **A confirmation that holds for one transaction for 15 minutes**: no longer needed once reads pass.

## Consequences

- Produzione data the agent reads leaves the PC towards GitHub Copilot and the model provider with no click; the
  Desk's masks still apply to every answer.
- An agent that claims the Desk chat's identity only loses rights, so the identity needs no secret.
