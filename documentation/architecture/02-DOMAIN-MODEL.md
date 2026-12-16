# Domain Model

## Bounded contexts

1. **Identity & Access** — organizations, users, teams, roles, tokens, audit
2. **Project Configuration** — projects, apps, environments, engines, profiles
3. **Test Management** — suites, cases, plans, metadata, source references
4. **Execution** — jobs, attempts, workers, cancellation, gates
5. **Evidence & Reporting** — artifacts, trends, flaky tracking
6. **Integrations** — external sync connectors
7. **Intelligence** — AI policies, healing, failure classification

## Key entities (logical)

```
Organization
  └── Project
        ├── Application
        ├── Environment
        ├── EngineBinding
        ├── ExecutionProfile
        ├── TestSuite
        │     └── TestCase (sourcePath → TypeScript file)
        ├── TestPlan
        ├── ExecutionJob
        │     └── ExecutionAttempt → ExecutionResult → EvidenceArtifact[]
        ├── QualityGate
        ├── IntegrationConnection
        ├── AiPolicy
        └── SelfHealingPolicy
```

## Identifiers

- Public IDs: ULID/UUID strings
- External IDs: optional maps for Jira/Zephyr/etc.
- Tenant key: `organizationId` on every tenant-owned aggregate root

## Invariants

- TestCase executable source must resolve to a TypeScript file under the project.
- ExecutionResult cannot be `passed` without a completed engine run.
- Cross-organization references are invalid.
- Healing mutations require policy level ≥ 2 and audit records.
