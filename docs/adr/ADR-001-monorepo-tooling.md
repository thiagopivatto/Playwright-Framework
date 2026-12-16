# ADR-001: Monorepo Tooling

## Status

Accepted — 2026-12-15

## Context

UQE spans apps, shared packages, engines, integrations, and workers. We need strict dependency isolation, fast incremental builds, and a single versioning/workspace model.

## Decision

Use **pnpm workspaces** with **Turborepo** for task orchestration.

## Consequences

- Strict `package.json` dependency declarations (pnpm).
- Cached `build`/`test`/`lint` pipelines via Turbo.
- Requires pnpm locally and in CI (documented in install guide).
