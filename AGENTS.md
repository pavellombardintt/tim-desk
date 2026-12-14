# AGENTS.md

TIM Desk: a podman container that holds the two TIM VPNs and gcloud, a local proxy with an agent lane and a user
lane, and a web page to connect, confirm agent requests and follow what goes through.

All access data (matricola, PSK, hosts, paths, tokens) is Desk configuration, never written in code: the project is
meant to be handed to colleagues.

## Agent skills

### Issue tracker

Issues live in GitHub Issues of `pavellombardintt/tim-desk`, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See
`docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
