#!/usr/bin/env node
import { resolveConfig } from '@uqe/configuration';
import { createCoreServices } from '@uqe/core';
import { createPlaywrightWebEngine } from '@uqe/engine-web-playwright';
import { createLogger } from '@uqe/shared';

const logger = createLogger('uqe-cli');

function println(message: string): void {
  process.stdout.write(`${message}\n`);
}

function printErr(message: string): void {
  process.stderr.write(`${message}\n`);
}

function printHelp(): void {
  println(`Universal QE CLI (uqe)

Usage:
  uqe <command>

Commands:
  help                 Show this help
  doctor               Run foundational diagnostics via configuration resolve
  engine list          List registered automation engines
  run smoke            Execute Playwright smoke navigation against example.com

Exit codes:
  0 success
  1 general failure
  2 invalid usage
`);
}

async function cmdDoctor(): Promise<number> {
  const resolved = resolveConfig({ env: process.env });
  if (!resolved.ok) {
    printErr(resolved.error.message);
    return 1;
  }
  println('Configuration OK');
  println(`Sources: ${resolved.value.sources.join(' → ')}`);
  println(`Default engine: ${resolved.value.config.defaultEngine}`);
  println(`AI enabled: ${resolved.value.config.ai.enabled}`);
  return 0;
}

async function cmdEngineList(): Promise<number> {
  const core = createCoreServices();
  core.engines.register(createPlaywrightWebEngine());
  for (const engine of core.engines.list()) {
    const caps = engine.capabilities();
    println(`${engine.id} (${engine.platform}) v${engine.version}`);
    println(`  features: ${caps.features.join(', ')}`);
  }
  return 0;
}

async function cmdRunSmoke(): Promise<number> {
  const core = createCoreServices();
  const registered = core.engines.register(createPlaywrightWebEngine());
  if (!registered.ok) {
    printErr(registered.error.message);
    return 1;
  }

  const outcome = await core.executor.execute({
    selection: { engineId: 'playwright' },
    session: {
      organizationId: 'local',
      projectId: 'smoke',
      environmentId: 'qa',
      workingDirectory: process.cwd(),
      config: {
        browser: 'chromium',
        headless: true,
        baseUrl: 'https://example.com/',
        screenshotOnFinish: true,
      },
    },
    test: {
      testId: 'cli-smoke',
      name: 'CLI Playwright smoke',
      sourcePath: 'cli/smoke',
      tags: ['smoke'],
      timeoutMs: 60_000,
      metadata: { url: 'https://example.com/' },
    },
  });

  if (!outcome.ok) {
    printErr(outcome.error.message);
    return 1;
  }

  const { result, executionId } = outcome.value;
  println(`executionId=${executionId}`);
  println(`status=${result.status}`);
  println(`durationMs=${result.durationMs}`);
  println(`evidence=${result.evidence.length}`);
  return result.status === 'passed' || result.status === 'passed_with_healing' ? 0 : 1;
}

async function main(argv: string[]): Promise<number> {
  const [command, subcommand] = argv;

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    return 0;
  }

  if (command === 'doctor') {
    return cmdDoctor();
  }

  if (command === 'engine' && subcommand === 'list') {
    return cmdEngineList();
  }

  if (command === 'run' && subcommand === 'smoke') {
    return cmdRunSmoke();
  }

  printErr(`Unknown command: ${argv.join(' ')}`);
  printHelp();
  return 2;
}

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    logger.error({ err: error }, 'CLI failed');
    process.exitCode = 1;
  });
