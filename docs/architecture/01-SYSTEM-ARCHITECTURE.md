# System Architecture

## Context

Universal QE sits between engineering teams and heterogeneous automation technologies. Users interact via Dashboard, CLI, or CI. The control plane manages tenancy, projects, tests, orchestration, AI policies, and integrations. Workers execute tests through engine plugins and return structured results plus evidence.

## Components

| Component | Responsibility |
|-----------|----------------|
| Dashboard | Human operations: projects, executions, reports, admin |
| CLI | Init, config, doctor, run, report — CI-friendly exit codes |
| API | Authz, domain services, OpenAPI, WebSocket live updates |
| Orchestrator | Job lifecycle, scheduling, worker assignment, cancellation |
| Plugin system | Discover/register engines, integrations, reporters, AI providers |
| Engine adapters | Translate unified requests into vendor-specific execution |
| Workers | Isolated execution hosts with capability advertising |
| Storage | PostgreSQL metadata, Redis coordination, object artifacts |
| AI gateway | Optional intelligence with policy and audit controls |

## Data flow (test execution)

1. User/CI requests execution with project, suite/tags, environment, profile.
2. API authorizes and creates `ExecutionJob`.
3. Orchestrator enqueues job; capable worker claims it.
4. Worker loads project config + selected engine; creates session.
5. Engine runs TypeScript tests; streams events; collects evidence.
6. Worker uploads artifacts; posts `ExecutionResult`.
7. Reporting aggregates; quality gates evaluate; integrations notified.

## Deployment views

- **Dev:** API + CLI + local worker + optional Postgres/Redis (or sqlite/dev substitutes only if explicitly documented — production path remains Postgres).
- **Self-host:** Compose stack — api, dashboard, worker, postgres, redis, minio.
- **Scale:** K8s deployments for api/dashboard; worker pools by capability; managed Postgres/Redis/S3.
