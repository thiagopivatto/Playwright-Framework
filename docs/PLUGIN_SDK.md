# Plugin SDK

Engines are adapters. Core never hardcodes product selectors.

## Manifest

Place `uqe.plugin.json` next to the engine package:

```json
{
  "id": "my-engine",
  "kind": "engine",
  "version": "0.1.0",
  "entry": "./dist/index.js",
  "platforms": ["custom"]
}
```

## Contract

Implement `@uqe/contracts` `TestEngine`:

1. `id`, `version`, `platform`
2. `capabilities()`
3. `validateConfig(config)`
4. `createSession(ctx)` → session with `start`, `execute`, `collectEvidence`, `dispose`

See `engines/api` and `engines/web-playwright` as references.

## Register locally

```ts
import { createCoreServices } from '@uqe/core';
import { createMyEngine } from 'my-engine';

const core = createCoreServices();
core.engines.register(createMyEngine());
```

## Rules

- Default off in project config (`engines.my-engine`)
- No AI on the hot path
- Evidence under `.uqe/evidence/<id>/`
- English-only public messages
