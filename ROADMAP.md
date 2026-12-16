# ROADMAP — Universal QE

Last updated: 2026-12-15

| Phase | Name | Status | Target outcome |
|-------|------|--------|----------------|
| 0 | Repository Discovery | VALIDATED | Empty greenfield confirmed; tooling inventory |
| 1 | Discovery & Architecture | VALIDATED | Architecture + ADRs + governance ledgers |
| 2 | Project Foundation | VALIDATED | Monorepo builds, lints, tests green (local NTFS) |
| 3 | Core Engine | VALIDATED | Engine registry + LocalExecutor + composition root |
| 4 | First Automation Engines | IN PROGRESS | Playwright VALIDATED; API + Database next |
| 5 | Execution Infrastructure | PLANNED | Local/docker runners, queue, artifacts |
| 6 | Enterprise Backend | PLANNED | Auth, orgs, RBAC, projects, executions API |
| 7 | Web Dashboard | PLANNED | Full operational UI on real APIs |
| 8 | AI & Adaptive Capabilities | PLANNED | Provider gateway, generation, healing, flaky intel |
| 9 | Integrations | PLANNED | Priority adapters with honest status |
| 10 | Security & Hardening | PLANNED | Isolation, secrets, vuln scanning, recovery |
| 11 | Release & Distribution | PLANNED | npm, Docker, Compose, K8s, docs, examples |

## Near-term milestones (current sprint)

1. Complete Phase 1 documentation set.
2. Scaffold pnpm + Turborepo monorepo.
3. Implement `@uqe/contracts`, `@uqe/shared`, `@uqe/configuration`, `@uqe/plugin-system`.
4. Validate build/lint/test.
5. Begin Phase 3 core engine.
