# SECURITY STATUS

Last updated: 2026-12-15

| Control | Status | Notes |
|---------|--------|-------|
| Secrets on disk | VALIDATED | `.uqe/secrets/` gitignored; loader in `@uqe/security` |
| API bearer auth | VALIDATED | `UQE_API_TOKEN` or `.uqe/secrets/api-token` |
| Simple RBAC | VALIDATED | admin/viewer via `.uqe/store/rbac.json` |
| Redaction | VALIDATED | Tokens/passwords redacted for logs/AI/webhooks |
| Path isolation | VALIDATED | Evidence/report serving blocked on traversal |
| Audit log | VALIDATED | `.uqe/audit/audit.jsonl` |
| Dependency audit in CI | IMPLEMENTED | `npm audit` informational |
| Multi-tenant Postgres RLS | FUTURE | Not required for local control plane |
| Secret encryption at rest (AES-GCM) | FUTURE | File permissions + gitignore for now |
