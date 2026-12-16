# Known Limitations & Compatibility

Last updated: 2026-12-15

## Current environment

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| Docker not installed on development host | Cannot validate Compose/images locally | Author templates; validate when Docker available |
| Windows-only current host | Cannot validate macOS/iOS workers or Safari WebKit on macOS | Capability gating; CI matrix later |
| NAS/SMB workspace (UNC path) | `pnpm install` fails (no symlink/CoW support) | Develop/build on local NTFS mirror; see installation guide |

## Product limitations (by design / honesty)

| Area | Limitation |
|------|------------|
| Engine parity | Engines advertise capabilities; no forced feature parity |
| iOS execution | Requires macOS + Xcode; documented as infrastructure-dependent |
| Desktop adapters | Not production-ready until OS-native validation passes |
| AI | Disabled by default until configured; never required for core flows |
| Integrations | Marked operational only after connection/functional validation |

## Compatibility matrix (target)

| Component | Supported | Notes |
|-----------|-----------|-------|
| Node.js | 20.x, 22.x | 22 recommended |
| OS (control plane) | Linux, Windows, macOS | |
| OS (workers) | Per worker package | |
| Browsers (Playwright) | Chromium, Firefox, WebKit | Engine-dependent |
| PostgreSQL | 15+ | Recommended primary DB |
| Redis | 7+ | Queues/cache |

Matrix rows for engines/integrations will be filled as each is VALIDATED.
