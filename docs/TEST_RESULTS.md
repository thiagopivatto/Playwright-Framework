# TEST RESULTS

Last updated: 2026-12-15

| Date | Environment | Command | Result | Notes |
|------|-------------|---------|--------|-------|
| 2026-12-15 | Local NTFS | build-all (incl. security/ai/integrations) | **PASS** | |
| 2026-12-15 | Local NTFS | vitest security/ai/integrations | **PASS** | 6 tests |
| 2026-12-15 | Local NTFS | doctor | **PASS** | Docker SKIP |
| 2026-12-15 | Local NTFS | `uqe ai status` | **PASS** | noop |
| 2026-12-15 | Local NTFS | `uqe integrate status` | **PASS** | junit VALIDATED |
| 2026-12-15 | Local NTFS | `uqe report --junit` | **PASS** | writes `.junit.xml` |
| 2026-12-15 | Local NTFS | API `/v1/health` + `/v1/projects` | **PASS** | bearer auth; 401 without token |
| 2026-12-15 | Root layout | file count | **PASS** | only essentials at root |
