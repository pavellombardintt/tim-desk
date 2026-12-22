# The agent gets its tools through MCP only

The Desk chat has no shell, so a script cannot reach it, while the Desk's MCP server reaches the Desk chat, VS Code
and Copilot CLI with one definition of each tool. Scripts and MCP tools would both be thin clients of the agent lane,
with the rules living once in the guard, but they would be two wrappers to keep in step. So every new capability for
the agent comes as an MCP tool only, with no script. The `tim-access` scripts (`http`, `kib`, `status`, `postman`)
stay until `trace-request` uses the MCP tools, and then go; skills stay, as the agent's instructions on how to use the
tools.

## Considered options

- **Scripts and MCP tools side by side**: they would let an agent work without an MCP entry, but neither works with
  the Desk off, since both go through the agent lane, so they give no extra way in.

## Consequences

- An agent that uses the Desk needs the MCP entry that `desk-clients.ps1` writes in `~/.copilot/mcp-config.json`,
  which VS Code and Copilot CLI both read.
