import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createAiGateway } from '@uqe/ai-gateway';
import { loadProjectConfig } from '@uqe/configuration';
import { nlActionsToPageObject, nlActionsToTypescript, parseNlDocument } from '@uqe/core';
import { hasFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

/** NL markdown → TypeScript (and optional Page Object). Instant template; optional AI polish. */
export async function cmdGenerate(argv: string[]): Promise<number> {
  const input = argv[0];
  if (!input) {
    printErr('Usage: uqe generate <tests/nl/file.md> [--page-object]');
    return 2;
  }

  const projectRoot = await activeProjectRoot();
  const sourcePath = path.isAbsolute(input) ? input : path.join(projectRoot, input);
  const markdown = await readFile(sourcePath, 'utf8');
  const doc = parseNlDocument(markdown);
  const baseName = path.basename(sourcePath, path.extname(sourcePath));
  let code = nlActionsToTypescript(baseName, doc.actions);

  const loaded = await loadProjectConfig(projectRoot);
  const aiEnabled = loaded.ok ? loaded.value.config.ai.enabled : false;
  const gateway = createAiGateway({ enabled: aiEnabled });

  if (gateway.status().live) {
    const polished = await gateway.explainFailure({
      testName: baseName,
      status: 'generate',
      error: `Rewrite this Playwright test to be idiomatic. Return ONLY TypeScript code.\n\n${code}`,
    });
    if (!polished.offline && polished.text.includes('import')) {
      code = polished.text.replace(/^```(?:ts|typescript)?\n?/i, '').replace(/\n?```$/i, '');
    }
  }

  const outDir = path.join(projectRoot, 'tests', 'generated');
  await mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, `${baseName}.spec.ts`);
  await writeFile(outPath, code, 'utf8');
  println(`Generated ${path.relative(projectRoot, outPath)} (${doc.actions.length} steps)`);

  if (hasFlag(argv, 'page-object') || hasFlag(argv, 'po')) {
    const className = `${baseName
      .split(/[^a-zA-Z0-9]+/)
      .filter(Boolean)
      .map((p) => p[0]!.toUpperCase() + p.slice(1))
      .join('')}Page`;
    const po = nlActionsToPageObject(className || 'GeneratedPage', doc.actions);
    const poPath = path.join(projectRoot, 'tests', 'pages', `${baseName}.page.ts`);
    await mkdir(path.dirname(poPath), { recursive: true });
    await writeFile(poPath, po, 'utf8');
    println(`Page object: ${path.relative(projectRoot, poPath)}`);
  }

  println(gateway.status().live ? 'AI polish: applied' : 'AI polish: skipped (deterministic, instant)');
  return 0;
}
