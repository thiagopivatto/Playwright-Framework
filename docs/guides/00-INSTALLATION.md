# Installation Guide

## Recommended

```bash
npm run setup
npm run dashboard   # http://127.0.0.1:4173
npm run serve       # http://127.0.0.1:4174 (API, bearer token)
```

## Prerequisites

- Node.js 20+ (22 recommended)
- npm

## Notes

- Prefer **npm** on NAS/SMB (no symlink requirement).
- `npm run setup` builds packages and installs Chromium.
- Docs live under `docs/`; Docker under `deploy/`; tooling under `config/`.
- CLI: `npm run run:all` / `node .\scripts\uqe.mjs run all`
