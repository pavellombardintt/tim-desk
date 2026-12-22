# The agent reads Kubernetes, and never writes it

The gcloud account the Desk logs in with can write to the clusters of produzione, and a read-only account is not
available, so the Desk is the only place left to hold the agent to reading. The gcloud token never leaves the
container towards the agent. Kubernetes reaches the agent, on the agent lane and in the Desk chat, only as reads
decided by the guard, on collaudo and on produzione alike and with no confirmation (ADR 0004): get, list, describe and
logs, with `--tail=500` by default, 60 s per command and no `watch`, in the namespaces the configuration allows for
each environment. Every write is denied, and so are exec, attach, port-forward, the API proxy and Secrets; no
confirmation can let one through. The user's own kube context, through the user lane, is unchanged.

## Considered options

- **Writes held for a confirmation**, as Kibana writes are: rejected for now, because a colleague can say Sì without
  reading, and a no with no exception is a guarantee tests can prove. It can come later as one more guard rule.
- **A read-only gcloud account**: the right floor, but not available.
- **Collaudo only, as in v1**: rejected with ADR 0004, since produzione is where a diagnosis most needs to look.
- **Namespaces recognised by a word in their name** (v1: `evo`): replaced by a list per environment in the
  configuration, which holds for produzione too and keeps TIM names out of the code.

## Consequences

- The guard must see each Kubernetes request (verb, resource, subresource, environment), so the agent's Kubernetes
  cannot go through a TLS passthrough like the user's kube forwards.
- The container holds a context for each environment's cluster; the agent names the environment, never a context.
- Logs, descriptions and ConfigMaps go to the agent through the masks, like every other answer of the agent lane.
