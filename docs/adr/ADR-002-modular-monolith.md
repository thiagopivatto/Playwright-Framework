# ADR-002: Modular Monolith Control Plane

## Status

Accepted — 2026-12-15

## Context

Enterprise platforms often split into microservices too early, increasing operational cost without proven scale needs.

## Decision

Ship the control plane as a **modular monolith** (Fastify app composing `@uqe/*` packages). Keep **execution workers** independently deployable.

## Consequences

- Clear package boundaries without network hops between domain modules.
- Simpler local development and transactional consistency.
- Can extract services later behind existing contracts if needed.
