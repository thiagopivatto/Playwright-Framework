# Engine & Plugin Contracts

## Plugin manifest (`uqe.plugin.json`)

```json
{
  "id": "@uqe/engine-web-playwright",
  "kind": "engine",
  "version": "0.1.0",
  "contractsVersion": "1",
  "displayName": "Playwright Web Engine",
  "entry": "./dist/index.js",
  "capabilities": ["web.browser.chromium", "web.screenshot", "web.trace"]
}
```

## Engine capabilities (examples)

- `web.browser.chromium|firefox|webkit|chrome|edge`
- `web.headless`, `web.headed`, `web.context.multi`
- `web.screenshot`, `web.video`, `web.trace`, `web.network.intercept`
- `api.http`, `api.graphql`, `api.websocket`
- `db.query`, `db.transaction`, `db.schema.validate`
- `mobile.android`, `mobile.ios`
- `desktop.windows`, `desktop.macos`, `desktop.linux`

Unsupported capability → structured error, never silent no-op.

## Result contract (engine-agnostic)

```ts
type ExecutionStatus =
  | 'passed'
  | 'failed'
  | 'skipped'
  | 'blocked'
  | 'cancelled'
  | 'error'
  | 'passed_with_healing';

interface EngineExecutionResult {
  status: ExecutionStatus;
  durationMs: number;
  error?: StructuredError;
  assertions: AssertionResult[];
  evidence: EvidenceArtifactRef[];
  healing?: HealingReport;
  engine: { id: string; version: string };
  metadata: Record<string, string>;
}
```

## Plugin host API (restricted)

Plugins may: log (structured), read their config slice, emit metrics, use injected HTTP client with egress policy.  
Plugins may not: access raw tenant DB pools, read other plugins' secrets, spawn unrestricted shell without policy.
