# The Desk limits the agent, not the user

The Desk goes to colleagues who hold write access to produzione, and a wrong prompt must not damage it through the
Desk. So the Desk limits what the agent does, and only on the agent lane and in the Desk chat; the user lane, the
kube forwards and the page stay the user's own tools, with no guard, and the user answers for what they do there.
Every rule on the agent lives in the guard, inside the container: a skill, a script or a question the agent asks in
chat is not a rule, because the agent can ignore, change or answer it itself. A confirmation is only the user's
click on the page, behind the page key.

## Considered options

- **Take the shell away from the agent**: the Desk cannot impose it on a colleague's client, and an agent with no
  shell runs no tests, builds or git.
- **Run the agent in a sandbox that sees only the agent lane**: the only real wall against an agent that goes around
  the Desk, but the Desk cannot impose it either; it stays the user's choice.
- **An MCP server instead of the scripts**: only another client of the agent lane, behind the same guard; it changes
  how the agent gets its tools, not what it may do.

## Consequences

- An agent with the user's shell can still reach the user lane (and so `/kube/token`) and `podman exec` (gcloud, and
  the page key, so its own confirmations). That is outside the Desk's limits, and the README says so.
- Making the agent lane stricter never takes anything away from the user lane.
