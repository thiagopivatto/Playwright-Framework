# Universal QE

**Local-first quality engineering for web, API, and database — with TypeScript or plain English.**

Universal QE (UQE) is a lean multi-app test framework. One folder per product. Configure and run everything from a **local control-plane dashboard**, or from the CLI when you prefer scripts and CI.

[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Stack](https://img.shields.io/badge/engines-Playwright%20%7C%20HTTP%20%7C%20SQLite%2FPostgres-0d6b4c)](#engines)

---

## Why Universal QE?

| Principle | What it means in practice |
|-----------|---------------------------|
| **Dashboard-first** | Configure targets, execute suites, inspect history, open evidence, and generate reports in one UI (`http://127.0.0.1:4173`). |
| **NL without AI tax** | Natural-language steps run instantly — no model on the hot path. AI is optional for generate/explain only. |
| **One folder per app** | `projects/<slug>/` isolates config, fixtures, NL, and TS tests per site or service. |
| **Lean on weak machines** | Engines load lazily; UI and API share one process; optional features stay default-off. |
| **Honest outcomes** | Failures are classified (application / automation / environment). No fake green. |

---

## Quick start

### Requirements

- Node.js **20+**
- npm (pnpm/yarn not required; NAS-friendly copy linking is used)
- Chromium via Playwright (installed by setup)

### Install

```bash
git clone <your-repo-url> universal-qe
cd universal-qe
npm run setup
```

`setup` installs dependencies, builds packages, links `@uqe/*` workspaces, and installs the Chromium browser.

### Open the control plane (recommended)

```bash
npm run serve
```

Open **[http://127.0.0.1:4173](http://127.0.0.1:4173)**.

From the dashboard you can:

1. **Switch project** (top bar)
2. **Configure** URLs, browser, retries, auth state, reporting, policies
3. **Execute** web / API / DB / natural-language / full suite
4. Browse **History**, **Evidence**, **Reports**, and **Insights** (flaky trend)

> Tip: `npm run serve` and `npm run dashboard` both start the same unified UI + API process.

### First run with the included example

```bash
npm run uqe -- project use thiago-pivatto
npm run serve
```

In the UI: **Execute → Run NL** (file `tests/nl/home-smoke.md`) or **Web smoke**.

---

## Control plane walkthrough

```text
┌─────────────────────────────────────────────────────────────┐
│  Universal QE                    Project ▾   Online · slug  │
├──────────┬──────────┬─────────┬──────────┬────────┬─────────┤
│ Execute  │Parameters│Configure│ History  │Evidence│ Reports │
└──────────┴──────────┴─────────┴──────────┴────────┴─────────┘
```

Dark neon UI (black / cyan / purple / hot pink). Responsive glass panels with glow accents.

| Tab | Purpose |
|-----|---------|
| **Execute** | Modes **Normal** or **Parallel** (workers + shard). Device list (iPhone / Pixel / Galaxy / iPad). Headed/headless. Launch web / API / DB / NL / full suite. |
| **Parameters** | Per-project environments, URLs, named links, variables, credential profiles, and secrets vault (values never in YAML). |
| **Configure** | Project identity, browser, default device list, auth `storageState`, timeouts, retries, quarantine, report formats, prod policies, AI toggle. |
| **History** | Recent executions with status, engine, duration, error snippet. |
| **Evidence** | Screenshot gallery + traces / API / DB artifacts. |
| **Reports** | Neon HTML reports with pass-rate meter, JSON / JUnit, NL timeline. |
| **Insights** | 30-day flaky trend bars from local history. |

### Concrete dashboard scenarios

**A. Smoke the marketing site**

1. Select project `thiago-pivatto`
2. Configure → Web URL `https://www.thiagopivatto.com/` → Save
3. Execute → **Web smoke**
4. Evidence → open the final screenshot
5. Reports → open HTML after a full suite

**B. Natural-language regression**

1. Execute → pick `tests/nl/home-smoke.md`
2. Optional tag: `smoke`
3. **Run NL** → open **Latest NL timeline** under Reports

**C. API + database health**

1. Configure → API base URL `https://httpbin.org`, SQLite `.uqe/data/local.db`
2. Execute → API path `/get` → **API**
3. Execute → DB query `SELECT 1 AS ok` → **Database**
4. Or **Full suite + report** for JUnit/HTML in one shot

**D. Mobile viewport**

1. Configure → Device `iPhone 13` (or set Device on Execute)
2. Run web or NL with trace enabled for debugging

---

## Repository layout

```text
universal-qe/
├── apps/
│   ├── cli/                 # `uqe` command
│   ├── dashboard/           # Control plane UI + API (primary)
│   └── api/                 # Legacy API-only server (optional)
├── packages/                # @uqe/core, configuration, security, …
├── engines/                 # web-playwright, api, database
├── projects/
│   ├── _shared/uqe.yaml     # Inherited defaults
│   └── <slug>/              # One app under test
│       ├── .uqe/config.yaml
│       ├── fixtures/
│       ├── ai/prompts.md
│       └── tests/{nl,web,api,db}/
├── extensions/vscode-uqe/   # Run/lint NL from the editor
├── docs/                    # Architecture, plugin SDK, status
└── scripts/                 # setup, build, doctor, uqe launcher
```

---

## Create and switch projects

```bash
# E-commerce style template
npm run uqe -- project create \
  --name "Shop" \
  --url https://shop.example.com \
  --api-url https://api.shop.example.com \
  --template shop

# SaaS / API-only
npm run uqe -- project create --name "Billing API" --template api-only --api-url https://httpbin.org

npm run uqe -- project list
npm run uqe -- project use shop
```

Templates: `basic` · `shop` · `saas` · `api-only`

Shared defaults live in `projects/_shared/uqe.yaml` and merge into each app config.

---

## Writing tests

### 1) Natural language (instant runner)

`projects/thiago-pivatto/tests/nl/home-smoke.md`:

```md
@smoke @web
# Home smoke

1. Open /
2. Expect title contains Pivatto
3. Expect to see Thiago
```

```bash
npm run uqe -- run nl tests/nl/home-smoke.md
npm run uqe -- run nl tests/nl/home-smoke.md --tag smoke
npm run uqe -- lint nl
```

**Supported steps (examples):**

| Step | Example |
|------|---------|
| Navigate | `Open /` · `Go to /pricing` |
| Interact | `Click "Buy"` · `Fill email with a@b.com` · `Select country with BR` |
| Pointer | `Hover "Menu"` · `Scroll down` · `Press Enter` |
| Wait | `Wait 200 ms` · `Wait for Welcome` |
| Assert | `Expect title contains App` · `Expect accessible` |
| API/DB | `GET /get expecting 200` · `SQL SELECT 1` · `graphql { __typename }` |
| Gherkin | `Given open /` · `When click "Login"` · `Then expect text "Hi"` |
| PT aliases | `Abrir /` · `Clicar Login` · `Preencher email with x` |

**Data-driven NL** (Markdown table → N runs):

```md
@login
# Login matrix

| user | pass |
| --- | --- |
| a@x.com | secret1 |
| b@x.com | secret2 |

1. Open /login
2. Fill email with {{user}}
3. Fill password with {{pass}}
4. Click "Sign in"
```

Generate TypeScript / Page Object:

```bash
npm run uqe -- generate tests/nl/home-smoke.md --page-object
```

### 2) Programmed TypeScript

Place tests under `tests/web`, `tests/api`, `tests/db`. Engine sessions honor `.uqe/config.yaml`. Use helpers in `tests/helpers/load-config.ts` (see the example project).

### 3) Record with Playwright codegen

```bash
npm run uqe -- record --url https://www.thiagopivatto.com/
```

---

## Engines

| Engine | Package | Typical use |
|--------|---------|-------------|
| **Web** | `@uqe/engine-web-playwright` | Smoke, NL browser steps, visual baseline, device emulation, storageState auth |
| **API** | `@uqe/engine-api` | HTTP GET/POST checks against `apiBaseUrl` |
| **Database** | `@uqe/engine-database` | SQLite (default) or Postgres; write/DDL blocked unless `allowWrite` |

Optional helpers (CLI): `uqe graphql`, `uqe email` (Mailpit/Mailhog), pact-lite contracts, HAR replay utilities.

---

## CLI cookbook (CI & automation)

The dashboard covers day-to-day work. The CLI is ideal for scripts and pipelines.

```bash
# Health
npm run doctor
npm run uqe -- doctor --compat
npm run bench

# Execution
npm run uqe -- run web
npm run uqe -- run web --headed --device "iPhone 13" --trace
npm run uqe -- run api --path /get --expect-status 200
npm run uqe -- run db --query "SELECT 1 AS ok"
npm run uqe -- run nl tests/nl/home-smoke.md --tag smoke
npm run uqe -- run all --shard 1/3

# Auth once per suite
npm run uqe -- auth login --user demo@example.com --password '***'
# then set auth.storageState in Configure (or config.yaml)

# Multi-project
npm run uqe -- workspace run --workers 2 -- run nl

# Queue
npm run uqe -- queue add run all
npm run uqe -- queue drain

# Quality gates
npm run uqe -- lint nl
npm run uqe -- lint secrets
npm run uqe -- compliance generate
npm run uqe -- heal --text "Log in"

# Watch mode
npm run uqe -- watch nl
```

### GitHub Actions sketch

```yaml
- run: npm run setup
- run: npm run lint:nl
- run: npm run uqe -- run all --shard ${{ matrix.shard }}
  strategy:
    matrix:
      shard: [1/2, 2/2]
- uses: actions/upload-artifact@v4
  with:
    name: uqe-reports
    path: projects/*/.uqe/reports/**
```

PR comment helper:

```bash
node scripts/pr-review-comment.mjs projects/thiago-pivatto
```

---

## Configuration reference

Primary file: `projects/<slug>/.uqe/config.yaml` — edit in the dashboard **Parameters** / **Configure** tabs or via CLI.

```yaml
project:
  name: Thiago Pivatto
  slug: thiago-pivatto
  application: Personal site
activeEnvironment: local
parameters:                    # project-wide non-secrets
  locale: en-US
environments:
  local:
    label: Local
    baseUrl: https://www.thiagopivatto.com/
    apiBaseUrl: https://httpbin.org
    adminUrl: https://www.thiagopivatto.com/
    links:                     # named bookmarks
      docs: https://example.com
    variables:                 # env-scoped non-secrets
      tenantId: demo
    secrets: [password, api-token]   # names only
    credentials:
      default:
        username: demo
        passwordSecret: password     # → .uqe/secrets/password
        tokenSecret: api-token
  staging:
    baseUrl: https://staging.example.com/
    apiBaseUrl: https://api.staging.example.com
auth:
  defaultCredential: default
  storageState: .uqe/auth/storage.json
engines:
  playwright:
    browser: chromium
    headless: true
```

### Easy env / secrets control

| Surface | How |
|---------|-----|
| **Dashboard → Parameters** | Switch env chips, edit URLs/links/vars, save secrets (masked). |
| **CLI env** | `uqe env list` · `uqe env use staging` · `uqe env set --url … --link docs=… --var k=v` · `uqe env params` |
| **CLI secret** | `uqe secret set password --value '…'` · `uqe secret list` · `uqe secret delete password` |
| **Tests** | `import { loadTargets } from '../../tests/helpers/load-config'` → `webUrl`, `params`, `getSecret()` |

Secrets stay out of YAML — files under `projects/<slug>/.uqe/secrets/` (gitignored) or env vars (`UQE_API_TOKEN`, `UQE_AUTH_USER`, …). Scan with `uqe lint secrets`.

---

## VS Code extension (optional)

Scaffold: `extensions/vscode-uqe`

- **UQE: Run NL file**
- **UQE: Lint NL file**
- **UQE: Open latest timeline**

Load via *Extensions: Install from Location…* pointing at that folder.

---

## Performance & design constraints

- Playwright / Chromium still need browser RAM — UQE minimizes everything *around* it
- Lazy engine imports: API/DB runs never load Playwright
- Single-process dashboard+API reduces overhead vs two servers
- Optional AI, Allure, OTLP, quarantine, visual, email — **off until enabled**

---

## Documentation map

| Doc | Contents |
|-----|----------|
| [docs/PLUGIN_SDK.md](docs/PLUGIN_SDK.md) | Build a custom engine |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Status of platform capabilities |
| [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) | Feature backlog 1–50 |
| [docs/guides/00-INSTALLATION.md](docs/guides/00-INSTALLATION.md) | Install deep-dive |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture (if present) |

---

## License

Apache-2.0 — see [LICENSE](LICENSE).

---

**Universal QE** — configure once in the control plane, run anywhere (UI, CLI, or CI), keep evidence local.
