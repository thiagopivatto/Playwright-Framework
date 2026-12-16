# INTEGRATION STATUS

Last updated: 2026-12-15

| Integration | Category | Status | Notes |
|-------------|----------|--------|-------|
| JUnit XML | Reporting | VALIDATED | `uqe report --junit` / suite auto-export |
| Webhook | Notifications | IMPLEMENTED | `UQE_WEBHOOK_URL` |
| Slack | Notifications | IMPLEMENTED | Via `SLACK_WEBHOOK_URL` when set |
| Teams | Notifications | IMPLEMENTED | Via `TEAMS_WEBHOOK_URL` when set |
| GitHub Actions | CI/CD | IMPLEMENTED | `.github/workflows/ci.yml` + JUnit artifact |
| Jira | ALM | NOT_STARTED | Future |
| TestRail / Zephyr / Xray | ALM | NOT_STARTED | Future |
| BrowserStack / Sauce / LambdaTest | Cloud | NOT_STARTED | Future |

**Rule:** status is never “connected” without a real URL/config or validated export.
