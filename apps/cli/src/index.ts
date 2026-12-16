#!/usr/bin/env node
import { resolveConfig } from '@uqe/configuration';
import {
  computeFlakyScores,
  createCoreServices,
  loadQuarantine,
  readExecutionHistory,
  saveQuarantine,
} from '@uqe/core';
import { createApiEngine } from '@uqe/engine-api';
import { createDatabaseEngine } from '@uqe/engine-database';
import { createPlaywrightWebEngine } from '@uqe/engine-web-playwright';
import { createLogger } from '@uqe/shared';
import { cmdAi } from './commands/ai.js';
import { cmdAuth } from './commands/auth.js';
import { cmdBench } from './commands/bench.js';
import { cmdCompliance } from './commands/compliance.js';
import { cmdConfigSet, cmdConfigShow } from './commands/config.js';
import { cmdEmail } from './commands/email.js';
import { cmdEnv } from './commands/env.js';
import { cmdGenerate } from './commands/generate.js';
import { cmdGraphql } from './commands/graphql.js';
import { cmdHeal } from './commands/heal.js';
import { cmdArtifacts, cmdHistory, cmdReport } from './commands/history.js';
import { cmdInit } from './commands/init.js';
import { cmdIntegrate } from './commands/integrate.js';
import { cmdLint } from './commands/lint.js';
import { cmdProject } from './commands/project.js';
import { cmdQueue } from './commands/queue.js';
import { cmdRecord } from './commands/record.js';
import { cmdRun } from './commands/run.js';
import { cmdSecret } from './commands/secret.js';
import { cmdServe } from './commands/serve.js';
import { cmdWatch } from './commands/watch.js';
import { cmdWorkspace } from './commands/workspace.js';
import { printErr, println } from './io.js';
import { activeProjectRoot } from './project-root.js';

const logger = createLogger('uqe-cli');

function printHelp(): void {
  println(`Universal QE — lean multi-app test runner

Projects:
  uqe project list|use|create [--template shop|saas|api-only]
  uqe workspace run --workers 2 -- run nl
  uqe config show|set
  uqe env list|use|show|set|get|params
  uqe secret list|set|get|delete

Author / NL:
  uqe run nl <file.md> [--tag smoke] [--device "iPhone 13"]
  uqe generate <file.md> [--page-object]
  uqe lint nl|secrets|all
  uqe record [--url …]
  uqe watch nl

Run:
  uqe run | run api|db|all [--shard 1/3] [--visual name] [--trace]
  uqe auth login --user … --password …
  uqe graphql --query '{ __typename }'
  uqe email --contains Welcome

Ops:
  uqe history | report | artifacts
  uqe queue add|list|worker|drain
  uqe heal --text "Login"
  uqe compliance generate
  uqe bench
  uqe doctor [--compat]
  uqe serve                 unified UI+API (default :4173)

Exit: 0 ok · 1 fail · 2 usage
`);
}

async function cmdDoctor(argv: string[]): Promise<number> {
  const resolved = resolveConfig({ env: process.env });
  if (!resolved.ok) {
    printErr(resolved.error.message);
    return 1;
  }
  println('Doctor OK');
  println(`Sources: ${resolved.value.sources.join(' → ')}`);
  println(`Default engine: ${resolved.value.config.defaultEngine}`);
  println(`AI: ${resolved.value.config.ai.enabled ? 'enabled' : 'disabled'}`);
  println(`Retries: ${resolved.value.config.execution.retries} (flakyOnly=${resolved.value.config.execution.retryFlakyOnly})`);

  if (argv.includes('--compat') || argv.includes('compat')) {
    const core = createCoreServices();
    core.engines.register(createPlaywrightWebEngine());
    core.engines.register(createApiEngine());
    core.engines.register(createDatabaseEngine());
    println('');
    println('Engine compatibility');
    for (const engine of core.engines.list()) {
      println(`  ${engine.id} v${engine.version} — ok`);
    }
  }

  // Refresh quarantine scores from history when enabled
  try {
    const projectRoot = await activeProjectRoot();
    const history = await readExecutionHistory(projectRoot, 200);
    if (history.length > 0 && resolved.value.config.quarantine.enabled) {
      const state = computeFlakyScores(history, resolved.value.config.quarantine.threshold);
      await saveQuarantine(projectRoot, state);
      const q = await loadQuarantine(projectRoot);
      const n = Object.values(q.entries).filter((e) => e.quarantinedAt).length;
      println(`Quarantine: ${n} test(s) flagged`);
    }
  } catch {
    // optional
  }

  return 0;
}

async function cmdEngineList(): Promise<number> {
  const core = createCoreServices();
  core.engines.register(createPlaywrightWebEngine());
  core.engines.register(createApiEngine());
  core.engines.register(createDatabaseEngine());
  for (const engine of core.engines.list()) {
    const caps = engine.capabilities();
    println(`${engine.id} (${engine.platform}) v${engine.version}`);
    println(`  features: ${caps.features.join(', ')}`);
  }
  return 0;
}

async function cmdCrawl(argv: string[]): Promise<number> {
  // Lightweight URL crawl → NL draft (item 34)
  const url = argv.find((a) => !a.startsWith('--'));
  if (!url) {
    printErr('Usage: uqe crawl <url>');
    return 2;
  }
  try {
    const res = await fetch(url);
    const html = await res.text();
    const titleMatch = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
    const title = (titleMatch?.[1] ?? 'Page').trim();
    const linkRe = new RegExp('<a[^>]+href=["\']([^"\']+)["\'][^>]*>([^<]{0,40})', 'gi');
    const links: Array<{ href: string; text: string }> = [];
    let match: RegExpExecArray | null;
    while ((match = linkRe.exec(html)) !== null && links.length < 8) {
      const href = match[1] ?? '';
      const text = (match[2] ?? '').trim();
      if (text && !href.startsWith('#') && !href.startsWith('mailto:')) {
        links.push({ href, text });
      }
    }
    println(`# Crawl draft — ${title}`);
    println('@generated @crawl');
    println('');
    println('1. Open /');
    println(`2. Expect title contains ${title.split(/\s+/)[0] ?? 'App'}`);
    for (const link of links) {
      println(`3. Click "${link.text.replace(/\s+/g, ' ').slice(0, 40)}"`);
      println(`4. Expect url contains ${link.href.startsWith('http') ? new URL(link.href).pathname : link.href}`);
      println('5. Open /');
    }
    println('');
    println('(Draft only — review before run. AI polish: uqe generate after saving as .md)');
    return 0;
  } catch (cause) {
    printErr(cause instanceof Error ? cause.message : String(cause));
    return 1;
  }
}

async function main(argv: string[]): Promise<number> {
  const [command, subcommand] = argv;

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    return 0;
  }

  if (command === 'init') return cmdInit(argv.slice(1));
  if (command === 'project') return cmdProject(argv.slice(1));
  if (command === 'workspace') return cmdWorkspace(argv.slice(1));
  if (command === 'config' && (subcommand === 'show' || !subcommand)) return cmdConfigShow();
  if (command === 'config' && subcommand === 'set') return cmdConfigSet(argv.slice(2));
  if (command === 'env') return cmdEnv(argv.slice(1));
  if (command === 'secret') return cmdSecret(argv.slice(1));
  if (command === 'doctor') return cmdDoctor(argv.slice(1));
  if (command === 'engine' && subcommand === 'list') return cmdEngineList();
  if (command === 'run') return cmdRun(argv.slice(1));
  if (command === 'generate') return cmdGenerate(argv.slice(1));
  if (command === 'lint') return cmdLint(argv.slice(1));
  if (command === 'record') return cmdRecord(argv.slice(1));
  if (command === 'watch') return cmdWatch(argv.slice(1));
  if (command === 'auth') return cmdAuth(argv.slice(1));
  if (command === 'heal') return cmdHeal(argv.slice(1));
  if (command === 'queue') return cmdQueue(argv.slice(1));
  if (command === 'bench') return cmdBench(argv.slice(1));
  if (command === 'compliance') return cmdCompliance(argv.slice(1));
  if (command === 'graphql') return cmdGraphql(argv.slice(1));
  if (command === 'email') return cmdEmail(argv.slice(1));
  if (command === 'crawl') return cmdCrawl(argv.slice(1));
  if (command === 'history') return cmdHistory(argv.slice(1));
  if (command === 'report') return cmdReport(argv.slice(1));
  if (command === 'artifacts') return cmdArtifacts(argv.slice(1));
  if (command === 'serve') return cmdServe(argv.slice(1));
  if (command === 'ai') return cmdAi(argv.slice(1));
  if (command === 'integrate') return cmdIntegrate(argv.slice(1));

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
