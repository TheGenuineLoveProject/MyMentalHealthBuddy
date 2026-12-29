# Production hostname association — read-only handoff

Owner-provided full PGHOST:
`ep-flat-flower-ae4clcb7.c-2.us-east-2.aws.neon.tech`

Provenance: owner pasted this exact hostname after opening Production Database
Settings. This addresses the previously truncated input. Do not ask for it again,
infer a suffix, use the database name as identity, or substitute the Replit app ID
for a Neon project ID. It has NOT been independently matched to a provider endpoint
record or the active deployed runtime.

| Association | Status |
|---|---|
| Full hostname as supplied from production settings workflow | OWNER-PROVIDED |
| Neon provider project ID for this exact hostname | UNVERIFIED |
| Neon branch ID for this exact hostname | UNVERIFIED |
| Active deployment's actual database endpoint | UNVERIFIED |
| Equality of that runtime endpoint and the supplied hostname | UNVERIFIED |

Existing docs/qualification records contained no authoritative match for this
exact hostname. Read-only integration-directory inspection returned Neon MCP
`not_setup`, not an existing authorized provider metadata connection. No connection
was added, no credential requested and no API key value accessed. This is not proof
that the owner lacks access in another account. Earlier deployment metadata
returned successful deployment status but no database binding; repeating that
lookup would not close this gate.

## Minimal next owner/support action

1. If an existing Neon project owner already has console access, ask them for an
   endpoint record with just this exact hostname, endpoint ID, project ID and
   branch ID. It must explicitly associate those fields, not infer IDs from names.
2. If this Replit-managed resource is inaccessible in the owner's Neon account,
   ask Replit support/the existing database infrastructure owner to supply that
   sanitized resource association. Replit documentation describes these production
   databases as managed by Replit; purchasing or connecting a new integration is
   neither required nor authorized by this handoff.
3. Separately ask the deployment owner for an existing active deployment/build
   configuration record mapping its database binding to the full endpoint hostname
   or database resource ID. Request the deployment/build identifier and source
   revision/digest where recorded. A provider endpoint record alone is insufficient.

Do not send a connection URL, username/password, token, query-string parameters,
environment dump or customer data. No new production diagnostic, restart or SQL
probe is requested. Exact provider-owner identity and record access permission
remain unknown to this agent.

References: Replit Database → Production → Settings; official documentation
https://docs.replit.com/features/data-and-storage/connection-details and
https://docs.replit.com/features/data-and-storage/development-and-production.

Owner screenshots also report seven-day point-in-time recovery and scheduled
backups off. Neither setting proves a restore rehearsal or runtime binding.
No recovery settings were changed. Existing migration/publication observations
remain separate historical evidence in the qualification ledger.

This handoff grants no production activation, migration, publication, forced
reauthentication or credential-rotation approval. The mapping gate does not
block independent isolated acceptance; full Task #60 scope remains open.
