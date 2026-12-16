# Universal Quality Engineering Platform (UQE)

Enterprise-ready, modular Quality Engineering ecosystem for designing, managing, generating, executing, analyzing, and reporting automated tests across web, API, database, mobile, and desktop platforms.

**Canonical tests are TypeScript.** YAML and natural language are authoring inputs that generate maintainable TypeScript. AI enhances the platform but is never required for core operation.

## Status

| Phase | Status |
|-------|--------|
| 0 — Discovery | Validated |
| 1 — Architecture | Documented |
| 2 — Foundation | In progress |
| 3+ — Core → Engines → Platform | Planned |

See [ARCHITECTURE.md](./ARCHITECTURE.md), [ROADMAP.md](./ROADMAP.md), and [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md).

## Requirements

- Node.js 20+ (22 recommended)
- [pnpm](https://pnpm.io) 9+

Optional later: Docker, PostgreSQL, Redis, Playwright browsers, platform SDKs for mobile/desktop workers.

## Quick start (developers)

```bash
pnpm install
pnpm build
pnpm test
pnpm lint
pnpm doctor
```

## Workspace layout

- `apps/` — API, dashboard, CLI, worker (upcoming)
- `packages/` — shared libraries (`@uqe/*`)
- `engines/` — automation engine adapters
- `integrations/` — external system adapters
- `documentation/` — architecture, ADRs, guides
- `infrastructure/` — Docker, database, Redis templates

## Package scope

All publishable libraries use the `@uqe/*` npm scope.

## License

Apache-2.0 — see [LICENSE](./LICENSE).
