# Universal Quality Engineering Platform — Architecture

**Product:** Universal QE (UQE)  
**Package scope:** `@uqe/*`  
**Document status:** APPROVED FOR IMPLEMENTATION  
**Last updated:** 2026-12-15

---

## 1. Executive Architecture Overview

Universal QE is a **modular monolith control plane** plus **independently deployable execution workers**, delivered as a TypeScript monorepo.

The platform provides a unified experience for authoring, managing, executing, analyzing, and reporting automated tests across web, API, database, mobile, and desktop targets — without requiring core source changes when onboarding a new project, engine, or integration.

### Architectural shape

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         PRESENTATION PLANE                              │
│   Web Dashboard (Next.js)  │  CLI (`uqe`)  │  Public SDK / REST API     │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────────────┐
│                         CONTROL PLANE (modular monolith)                │
│  Auth/RBAC │ Projects │ Test Mgmt │ Orchestrator │ Reporting │ AI       │
│  Config    │ Plugins  │ Engines   │ Integrations │ Security  │ Audit    │
└───────┬───────────────────────────────┬─────────────────────────────────┘
        │                               │
        ▼                               ▼
┌───────────────────┐         ┌───────────────────────────────────────────┐
│  Persistence      │         │           EXECUTION PLANE                 │
│  PostgreSQL       │         │  Local Runner │ Container │ Remote Worker │
│  Redis            │         │  Engine Adapters (Playwright, API, DB…)   │
│  Object Storage   │         │  Evidence Collection │ Isolation          │
└───────────────────┘         └───────────────────────────────────────────┘
```

### Non-negotiable design rules

1. **Canonical tests are TypeScript files** — YAML/NL are authoring inputs that generate TS.
2. **Engines are adapters** — no vendor lock-in in the control plane.
3. **AI is optional** — all core flows work offline / without AI providers.
4. **Configuration-driven projects** — new projects never require core edits.
5. **Multi-tenant from day one** — org isolation in domain and data access layers.
6. **No fake success** — executions, integrations, and engines report real outcomes only.

---

## 2. Recommended Technology Stack

| Layer | Choice | Justification |
|-------|--------|---------------|
| Language | TypeScript 5.x (strict) | Strong contracts, shared types across apps/packages, Playwright-native |
| Runtime | Node.js 22 LTS | Current LTS, native fetch, good worker/thread support |
| Monorepo | **pnpm workspaces + Turborepo** | Fast installs, strict dependency isolation, proven task graph |
| API | Fastify + Zod + OpenAPI | Performance, schema-first validation, first-class TS |
| Dashboard | Next.js (App Router) + React | SSR/CSR flexibility, enterprise SaaS patterns |
| DI | `tsyringe` (or lightweight custom container) | Explicit composition roots without NestJS coupling |
| ORM / DB | PostgreSQL + Drizzle ORM | SQL-first, typed migrations, multi-tenant friendly |
| Cache/Queue | Redis + BullMQ | Proven job queues, locks, worker coordination |
| Objects | Local FS (dev) + S3-compatible (prod) | Portable artifacts |
| Auth | Session + API tokens (OIDC-ready) | Self-host first; enterprise IdP later |
| Logging | Pino | Structured JSON logs |
| Testing | Vitest + Playwright | Fast unit/integration; E2E for dashboard |
| Lint/Format | ESLint 9 flat + Prettier | Standard TS quality gate |
| Containers | Docker Compose / K8s templates | Self-host & scale workers (authored even if Docker absent locally) |
| Desktop workers | Platform-native (FlaUI/.NET, macOS AX, Linux AT-SPI) | Honest OS coverage via versioned RPC contracts |

### Explicitly deferred / avoided (initially)

- Microservices split of the control plane (premature).
- NestJS (heavier convention surface than needed for modular packages).
- Hard dependency on any single cloud AI or device farm vendor.

---

## 3. High-Level Architecture Diagram

```mermaid
flowchart TB
  subgraph Clients
    DASH[Dashboard]
    CLI[CLI]
    CI[CI/CD Pipelines]
  end

  subgraph ControlPlane["Control Plane (@uqe/api)"]
    API[REST + WebSocket API]
    AUTH[Auth / RBAC]
    PM[Project & Config Services]
    TM[Test Management]
    ORCH[Execution Orchestrator]
    AI[AI Gateway]
    INT[Integration Hub]
    RPT[Reporting & Evidence]
  end

  subgraph Data
    PG[(PostgreSQL)]
    RD[(Redis)]
    S3[(Object Storage)]
  end

  subgraph ExecutionPlane
    WM[Worker Manager]
    LW[Local Worker]
    CW[Container Worker]
    RW[Remote OS Workers]
    ENG[Engine Plugins]
  end

  DASH --> API
  CLI --> API
  CI --> API
  CLI --> LW

  API --> AUTH
  API --> PM
  API --> TM
  API --> ORCH
  API --> AI
  API --> INT
  API --> RPT

  AUTH --> PG
  PM --> PG
  TM --> PG
  ORCH --> RD
  ORCH --> PG
  RPT --> PG
  RPT --> S3
  AI --> PG

  ORCH --> WM
  WM --> LW
  WM --> CW
  WM --> RW
  LW --> ENG
  CW --> ENG
  RW --> ENG
```

---

## 4. Monorepo Structure

```
universal-qe/
├── apps/
│   ├── api/                 # Control-plane HTTP/WS API
│   ├── dashboard/           # Next.js enterprise UI
│   ├── cli/                 # `uqe` CLI
│   └── worker/              # Generic TS execution worker
├── packages/
│   ├── contracts/           # Shared interfaces, DTOs, Zod schemas
│   ├── shared/              # Errors, logging, IDs, result types
│   ├── configuration/       # Config load/merge/validate/precedence
│   ├── plugin-system/       # Discovery, registration, sandbox boundaries
│   ├── engine-registry/     # Engine capability registry
│   ├── core/                # Domain services & execution lifecycle
│   ├── execution/           # Orchestration, jobs, cancellation
│   ├── test-management/     # Suites, cases, metadata, plans
│   ├── reporting/           # Result models, aggregations
│   ├── evidence/            # Artifact collection & redaction
│   ├── ai/                  # Provider abstraction & policies
│   ├── security/            # Crypto, secrets, RBAC helpers
│   ├── storage/             # DB repos + object storage adapters
│   ├── observability/       # Metrics/traces interfaces
│   └── sdk/                 # Public programmatic SDK
├── engines/
│   ├── web-playwright/
│   ├── web-selenium/        # later
│   ├── web-cypress/         # later
│   ├── api/
│   ├── database/
│   ├── mobile-appium/       # later
│   └── desktop-*/           # later + native workers
├── integrations/            # One package per provider adapter
├── workers/
│   ├── windows/             # .NET FlaUI worker (later)
│   ├── macos/               # later
│   └── linux/               # later
├── infrastructure/
├── documentation/
├── examples/
├── templates/
├── scripts/
└── tests/
```

Packages are created **when they have real code**. Empty placeholder packages are not published.

---

## 5. Core Domain Model

### Tenancy & identity

- `Organization` — top-level tenant boundary
- `User`, `Team`, `Membership`
- `Role`, `Permission`, `ApiToken`
- `AuditEvent`

### Quality domain

- `Project` — isolated QE workspace
- `Application` — system under test (web/api/mobile/desktop/db)
- `Environment` — dev/qa/uat/staging/prod (+ custom)
- `EngineBinding` — project ↔ engine + config
- `TestSuite`, `TestCase`, `TestPlan`
- `TestMetadata` — tags, priority, requirements, external IDs
- `ExecutionProfile` — concurrency, retries, browsers/devices
- `ExecutionJob`, `ExecutionAttempt`, `ExecutionResult`
- `EvidenceArtifact`
- `QualityGate`, `QualityGateEvaluation`
- `IntegrationConnection`
- `AiPolicy`, `SelfHealingPolicy`

### Aggregate boundaries

Projects belong to Organizations. Executions belong to Projects. Evidence belongs to ExecutionAttempts. Cross-tenant references are forbidden at the repository layer.

---

## 6. Engine Interface (contract summary)

Every automation engine implements `AutomationEngine`:

```ts
interface AutomationEngine {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly platform: EnginePlatform; // web | api | database | mobile | desktop
  capabilities(): EngineCapabilities;
  validateConfig(config: unknown): ValidationResult;
  createSession(ctx: EngineSessionContext): Promise<EngineSession>;
}

interface EngineSession {
  execute(request: ExecuteTestRequest): Promise<EngineExecutionResult>;
  collectEvidence(options: EvidenceOptions): Promise<EvidenceArtifactRef[]>;
  dispose(): Promise<void>;
}
```

Capabilities are **advertised**, not assumed. Unsupported features return explicit `CapabilityNotSupported` errors.

---

## 7. Plugin Architecture

- **Manifest:** `uqe.plugin.json` with id, version, contracts version, capabilities, entrypoints.
- **Discovery:** workspace packages + configured external plugin paths.
- **Registration:** `PluginRegistry.register(plugin)` with semver contract checks.
- **Lifecycle:** `init → start → stop → dispose`.
- **Isolation:** plugins receive a restricted `PluginHost` API (no raw DB credentials, no cross-tenant access).
- **Failure policy:** plugin crash must not take down the control plane process; workers isolate engine execution.

Plugin kinds: `engine`, `integration`, `reporter`, `ai-provider`, `storage`, `notifier`, `auth-provider`.

---

## 8. Execution & Worker Architecture

### Control plane responsibilities

Queue jobs, match worker capabilities, track status, cancel, aggregate results, store evidence metadata.

### Worker responsibilities

Register capabilities + heartbeat, pull/accept jobs, execute via engine adapters, stream logs, upload artifacts, report terminal status, graceful shutdown.

### Protocols

- Worker ↔ Control: HTTPS + WebSocket (or Redis streams for job claims)
- Versioned `WorkerProtocol` messages in `@uqe/contracts`
- Capability matching: platform, engines, browsers, OS, resources

### Isolation levels

1. Local process (dev)
2. Container worker (recommended CI/prod)
3. OS-native worker for desktop automation

---

## 9. AI Architecture

```
Authoring / Failure / Healing  →  AiGateway  →  ProviderAdapter (Claude|OpenAI|Gemini|Local)
                                      ↓
                               PolicyEngine (PII redaction, tool allowlist, approval gates)
```

- AI never silently mutates expected assertions.
- Generated code requires review per project policy before execution/persist.
- Self-healing levels 0–4 as product requirements; evidence + audit mandatory.
- Platform fully operational with AI disabled.

---

## 10. Multi-Tenant Security Architecture

- Every mutable entity carries `organizationId`.
- Repositories require `TenantContext`; missing tenant fails closed.
- RBAC: org roles + project roles; resource checks on sensitive ops.
- Secrets encrypted at rest (AES-GCM via `@uqe/security`); never logged.
- Workers receive **scoped, short-lived** execution credentials only.
- Audit log for authz failures, secret access, healing approvals, admin actions.
- Future: PostgreSQL RLS as defense-in-depth (planned after schema stabilizes).

---

## 11. Database & Storage Strategy

| Concern | Store |
|---------|-------|
| Entities, RBAC, executions metadata | PostgreSQL |
| Job queues, locks, live presence | Redis |
| Screenshots, videos, traces, reports | Object storage |
| Project test source | Git / filesystem (project repo) |

Drizzle migrations under `infrastructure/database/migrations`.

Default DB ops in engines: **read-only**; destructive SQL requires explicit project authorization.

---

## 12. Integration Architecture

`IntegrationAdapter` contract: `connect`, `testConnection`, `health`, capability map, rate-limit/retry hooks.

Adapters live under `integrations/<provider>` and are registered as plugins.  
**Status honesty:** an adapter is VALIDATED only after live or contract-tested API validation — never because a settings page exists.

Priority order: Jira → Azure DevOps → Zephyr → GitHub Actions → Jenkins → GitLab CI → Allure → TestRail → Xray → BrowserStack → Sauce Labs → others.

---

## 13. Web Dashboard Architecture

Next.js App Router application consuming the control-plane API.

Modules: Executive Dashboard, Projects, Test Management, Executions (live WS), AI Assistant, Reporting, Administration.

Design system: shared tokens, light/dark, accessible components, empty/loading/error states.  
No mock-as-production data: screens bind to real APIs; demo mode is explicitly labeled if used.

---

## 14. Configuration Precedence

Highest → lowest:

1. CLI flags  
2. Environment variables (`UQE_*`)  
3. Project local config (`.uqe/config.yaml`)  
4. Environment-specific overlays  
5. Organization defaults  
6. Framework defaults  

All configs validated with Zod before use; errors are actionable.

---

## 15. Phased Implementation Roadmap

See `ROADMAP.md`. Summary:

| Phase | Focus |
|-------|--------|
| 0 | Discovery |
| 1 | Architecture (this document set) |
| 2 | Monorepo foundation |
| 3 | Core engine + registries |
| 4 | Playwright → API → Database engines |
| 5 | Execution infrastructure |
| 6 | Enterprise backend (auth, tenancy, projects) |
| 7 | Dashboard |
| 8 | AI + self-healing |
| 9 | Integrations |
| 10 | Hardening |
| 11 | Release & distribution |

---

## 16. Risks & Constraints

| Risk | Mitigation |
|------|------------|
| Scope explosion | Strict phase gates; VALIDATED status only with evidence |
| Fake integrations | Integration ledger + connection tests |
| Desktop/mobile OS limits | Capability detection; native workers; honest limitations |
| No Docker on current host | Author Compose/K8s; validate containers when available |
| AI safety | Policy engine, approval gates, redaction |
| NAS I/O latency | Local caches; incremental builds via Turborepo |
| Multi-engine feature envy | Capability advertising, not forced parity |

---

## 17. Initial Acceptance Criteria (Phase 2–3)

- [ ] `pnpm install` succeeds
- [ ] `pnpm build` / `pnpm test` / `pnpm lint` succeed
- [ ] `@uqe/contracts`, `@uqe/shared`, `@uqe/configuration`, `@uqe/plugin-system` publishable locally
- [ ] Plugin register/discover unit tests pass
- [ ] Config precedence + validation unit tests pass
- [ ] Architecture & governance docs present and accurate

---

## 18. Blocking Questions for Product Owner

None blocking Phase 2–3. Proceeding with these defaults:

1. **Product name / npm scope:** Universal QE / `@uqe`
2. **License:** Apache-2.0 (commercial-friendly; changeable before public release)
3. **Auth v1:** local users + API tokens (OIDC later)
4. **Primary first engine:** Playwright web

Ask only if you want different defaults for license, branding, or auth provider mandate.
