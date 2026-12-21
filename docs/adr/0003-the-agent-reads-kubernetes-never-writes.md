# The agent reads Kubernetes, and never writes it

The gcloud account the Desk logs in with can write to the clusters of produzione, and a read-only account is not
available, so the Desk is the only place left to hold the agent to reading. The gcloud token never leaves the
container towards the agent. Kubernetes reaches the agent, on the agent lane and in the Desk chat, only as reads
decided by the guard: get, list, watch, logs and describe. Every write is denied, and so are exec, attach,
port-forward, the API proxy and Secrets; no confirmation can let one through. The Desk chat has no tool that writes at
all. The user's own kube context, through the user lane, is unchanged.

## Considered options

- **Writes held for a confirmation**, as Kibana writes are: rejected for now, because a colleague can say Sì without
  reading, and a no with no exception is a guarantee tests can prove. It can come later as one more guard rule.
- **A read-only gcloud account**: the right floor, but not available.

## Consequences

- The guard must see each Kubernetes request (verb, resource, subresource), so the agent's Kubernetes cannot go
  through a TLS passthrough like the user's kube forwards.
- Logs, descriptions and ConfigMaps go to the agent through the masks, like every other answer of the agent lane.
