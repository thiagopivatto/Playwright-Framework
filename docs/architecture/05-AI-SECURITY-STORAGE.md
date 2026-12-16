# AI, Security, Database & Dashboard Architecture

## AI

- `AiProvider` adapters behind `AiGateway`
- Features: generation, explanation, failure classification, healing suggestions, prioritization
- Safety: untrusted inputs, redaction, tool allowlists, human approval policies
- Self-healing levels 0–4; recovered runs marked `passed_with_healing`

## Multi-tenant security

- TenantContext required on repositories
- RBAC at org and project scope
- Encrypted secrets; short-lived worker credentials
- Audit trail for sensitive operations
- Planned RLS after schema stabilization

## Database & storage

- PostgreSQL: system of record
- Redis: queues, locks, ephemeral coordination
- S3-compatible / local FS: evidence blobs
- Drizzle migrations versioned under `infrastructure/database`

## Dashboard

- Next.js App Router, typed API client from OpenAPI
- Modules: executive, projects, tests, executions, AI, reports, admin
- Real-time execution via WebSocket
- Accessibility and theme support required

## Integrations

- Adapter pattern with health + connection tests
- Honest operational status in `INTEGRATION_STATUS.md`
