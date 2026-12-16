# Installation Guide

## Prerequisites

- Node.js 20+ (22 recommended)
- pnpm 9+
- Git

Optional later: Docker, PostgreSQL 15+, Redis 7+

## Install (local NTFS recommended on Windows)

```bash
git clone <repository-url> universal-qe
cd universal-qe
pnpm install
pnpm build
pnpm test
pnpm doctor
```

## Windows + NAS / SMB caveat

pnpm requires filesystem symlink (or junction) support for workspace packages. SMB/NAS shares often **do not** support symlinks, which causes `pnpm install` to fail with symlink errors.

**Recommended development workflow on Windows:**

1. Keep the repository on local NTFS (for example `C:\Users\<you>\Projects\universal-qe`), **or**
2. Mirror the NAS project to a local directory for `pnpm install` / build / test, then sync source changes back.

Mapped drive letters (`Q:\`) help some tools, but do not enable symlinks on SMB.

The repository `.npmrc` uses `package-import-method=copy` to avoid reflink/CoW crashes on network volumes; workspace linking still needs a symlink-capable volume.
