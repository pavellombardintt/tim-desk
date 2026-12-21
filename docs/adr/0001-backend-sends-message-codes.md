# The backend sends message codes, the page translates them

The page speaks Italian or English, chosen per user. Everything the backend shows the user (Activity rows, errors,
confirmation sentences, guided setup steps) leaves it as a message code with parameters (`level_dropped {level: 2}`),
never as a written sentence, and the page turns it into text in the current language. We chose this over translating
in the backend by the personal configuration's language because switching language then also rewrites the Activity
rows already recorded, and every translation lives in one place, the page's.

## Consequences

- Only what the user reads is coded: pino logs, messages to the agent and agent-lane answers stay plain English.
- The Windows toast is not drawn by the page, so it reads the language from the personal configuration itself.
