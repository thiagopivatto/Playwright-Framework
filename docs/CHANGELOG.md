# Changelog

## [0.2.0] — 2026-12-15

### Added

- Local control-plane API (`apps/api`) with bearer auth, orgs/projects store, executions.
- `@uqe/security` — secrets, redaction, path isolation, audit log.
- `@uqe/ai-gateway` — noop + OpenAI-compatible provider; `uqe ai status|explain`.
- `@uqe/integrations` — JUnit export, webhooks, integration status; CI JUnit upload.
- Clean root layout: `docs/`, `deploy/`, `config/`.

### Changed

- Governance docs moved under `docs/`.
- Docker assets moved under `deploy/`.
- Tooling configs moved under `config/`.

## [0.1.0] — 2026-12-15

- Local-first engines (web/API/DB), CLI, dashboard, suite reports.
