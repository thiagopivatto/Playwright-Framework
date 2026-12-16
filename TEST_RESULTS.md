# TEST RESULTS

Last updated: 2026-12-15

| Date | Environment | Command | Result | Notes |
|------|-------------|---------|--------|-------|
| 2026-12-15 | Local NTFS mirror | `pnpm build` | **PASS** | 8 packages including Playwright engine + CLI |
| 2026-12-15 | Local NTFS mirror | `pnpm test` | **PASS** | 26 tests (includes live Chromium navigation) |
| 2026-12-15 | Local NTFS mirror | `pnpm lint` | **PASS** | |
| 2026-12-15 | Local NTFS mirror | `node apps/cli/dist/index.js run smoke` | **PASS** | Real navigation to example.com; screenshot evidence=1 |
| 2026-12-15 | Local NTFS mirror | `node scripts/doctor.mjs` | **PASS** | Docker optional FAIL |

## Package test counts

| Package | Tests passed |
|---------|--------------|
| `@uqe/shared` | 6 |
| `@uqe/contracts` | 5 |
| `@uqe/configuration` | 5 |
| `@uqe/plugin-system` | 3 |
| `@uqe/engine-registry` | 3 |
| `@uqe/core` | 1 |
| `@uqe/engine-web-playwright` | 3 (incl. live browser) |
| `@uqe/cli` | 0 (passWithNoTests) |
| **Total** | **26** |

## Live Playwright evidence

- Target: `https://example.com/`
- Browser: Chromium headless
- Result: `status=passed`, screenshot artifact collected under `.uqe/evidence/`
