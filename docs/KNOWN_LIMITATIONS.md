# Known Limitations

Last updated: 2026-12-15

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| Docker may be absent | Cannot live-validate images | Templates in `deploy/`; validate when Docker available |
| NAS/SMB + pnpm | Symlink failures | `npm run setup` copy-based linking |
| Turbo on UNC | Glob discovery fails | `scripts/build-all.mjs` |
| AI offline by default | No live explanations until keys set | Noop provider always works |
| Webhook optional | No notifications until URL set | Honest `NOT_CONFIGURED` status |
| No Postgres control plane | Single-machine file store | Sufficient for local/NAS; SaaS is future |
