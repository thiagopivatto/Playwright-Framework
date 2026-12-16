# Architecture Decision Records Index

Full ADRs live in `documentation/adr/`. This file is the executive index.

| ID | Title | Status | Decision |
|----|-------|--------|----------|
| ADR-001 | Monorepo tooling | Accepted | pnpm workspaces + Turborepo |
| ADR-002 | Control plane shape | Accepted | Modular monolith (Fastify), not microservices |
| ADR-003 | Primary language | Accepted | TypeScript / Node 22 |
| ADR-004 | Persistence | Accepted | PostgreSQL + Drizzle; Redis for queues |
| ADR-005 | First automation engine | Accepted | Playwright web first |
| ADR-006 | Canonical test format | Accepted | TypeScript only; YAML/NL generate TS |
| ADR-007 | AI dependency | Accepted | Optional enhancement; core must work offline |
| ADR-008 | Package scope & license | Accepted | `@uqe/*`, Apache-2.0 |
| ADR-009 | Desktop automation | Accepted | Native OS workers via versioned contracts; no fake TS-only coverage |
| ADR-010 | Dashboard framework | Accepted | Next.js App Router |
