# Implementation status — improvement backlog (1–50)

All items shipped as **lean, default-off** capabilities (2026-12-16).

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | NL vocab | done | wait/scroll/select/upload/hover/press/iframe |
| 2 | Gherkin | done | Given/When/Then/And/But |
| 3 | Page Object generate | done | `uqe generate --page-object` |
| 4 | Data-driven NL | done | Markdown tables + `{{var}}` |
| 5 | Tags/suites | done | `@smoke` + `--tag` |
| 6 | Record mode | done | `uqe record` → Playwright codegen |
| 7 | NL lint | done | `uqe lint nl` |
| 8 | Accessibility step | done | `Expect accessible` (lightweight) |
| 9 | Workspaces parallel | done | `uqe workspace run --workers N` |
| 10 | Config inheritance | done | `projects/_shared/uqe.yaml` |
| 11 | Named envs + secrets | done | env keys + `.uqe/secrets` + scan |
| 12 | Fixtures | done | `fixtures/` on project create |
| 13 | Pact-lite | done | `@uqe/contracts` pact helpers |
| 14 | Mobile web | done | `--device "iPhone 13"` |
| 15 | Visual engine | done | hash/baseline under `.uqe/visual` |
| 16 | Email engine | done | `uqe email` (Mailpit/Mailhog) |
| 17 | Auth storageState | done | `uqe auth login` + config |
| 18 | GraphQL | done | `uqe graphql` + NL step |
| 19 | WebSocket/SSE | done | `websocket-check` helpers |
| 20 | Network/HAR | done | `network-mock` HAR replay helpers |
| 21 | Smart retry | done | flaky-only retries in LocalExecutor |
| 22 | Quarantine | done | score file + doctor refresh |
| 23 | Timeouts/budget | done | stepTimeoutMs, failFast |
| 24 | Isolation | done | fresh browser context; SQL allowlist |
| 25 | CI shards | done | `--shard 1/3` |
| 26 | Local queue | done | `.uqe/queue.json` worker |
| 27 | Step timeline HTML | done | `.uqe/reports/timelines/` |
| 28 | API JSON diff | done | `diffJson` + graphql `--expect-json` |
| 29 | Allure/OTLP | done | optional report formats |
| 30 | Flaky dashboard | done | `/api/flaky` panel |
| 31 | Trace one-click | done | `--trace` + evidence zip links |
| 32 | Healing assist | done | `uqe heal --approve` (suggest only) |
| 33 | Failure classifier | done | printed on fail |
| 34 | Crawl → NL | done | `uqe crawl <url>` |
| 35 | PR review comment | done | `scripts/pr-review-comment.mjs` |
| 36 | Prompt packs | done | `projects/<app>/ai/prompts.md` |
| 37 | Secret scanning | done | `uqe lint secrets` |
| 38 | SQL sandbox | done | `allowedSchemas` |
| 39 | SBOM/audit gate | done | CI audit + optional fail |
| 40 | Policy engine | done | block headed/write in prod |
| 41 | VS Code extension | done | `extensions/vscode-uqe` scaffold |
| 42 | Templates | done | shop/saas/api-only/basic |
| 43 | Plugin SDK | done | `docs/PLUGIN_SDK.md` |
| 44 | Doctor compat | done | `uqe doctor --compat` |
| 45 | Bench | done | `uqe bench` |
| 46 | Living docs | done | README 5‑min + cookbook |
| 47 | Unify dashboard+API | done | `uqe serve` → one process |
| 48 | Watch mode | done | `uqe watch nl` |
| 49 | i18n steps PT/EN | done | PT aliases in parser |
| 50 | Compliance pack | done | `uqe compliance generate` |

Honest gaps: Marketplace publish, pixelmatch native diffs, and full SaaS remain future.
