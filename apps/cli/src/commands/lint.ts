import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { lintNlMarkdown, parseNlDocument } from '@uqe/core';
import { scanProjectSecrets } from '@uqe/security';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

async function listNlFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(current: string) {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
    }
  }
  await walk(dir);
  return out.sort();
}

export async function cmdLint(argv: string[]): Promise<number> {
  const target = argv[0] ?? 'nl';
  const projectRoot = await activeProjectRoot();

  if (target === 'secrets') {
    const hits = await scanProjectSecrets(projectRoot);
    if (hits.length === 0) {
      println('Secret scan: clean');
      return 0;
    }
    printErr(`Secret scan: ${hits.length} hit(s)`);
    for (const hit of hits) {
      printErr(`  ${hit.file}:${hit.line} [${hit.rule}] ${hit.excerpt}`);
    }
    return 1;
  }

  if (target !== 'nl' && target !== 'all') {
    printErr('Usage: uqe lint nl | uqe lint secrets | uqe lint all');
    return 2;
  }

  const fileArg = argv[1] && !argv[1].startsWith('--') ? argv[1] : undefined;
  const files = fileArg
    ? [path.isAbsolute(fileArg) ? fileArg : path.join(projectRoot, fileArg)]
    : await listNlFiles(path.join(projectRoot, 'tests', 'nl'));

  if (files.length === 0) {
    println('No NL files under tests/nl');
    return 0;
  }

  let errors = 0;
  for (const file of files) {
    const markdown = await readFile(file, 'utf8');
    const issues = lintNlMarkdown(markdown);
    const doc = parseNlDocument(markdown);
    const rel = path.relative(projectRoot, file);
    if (issues.length === 0) {
      println(`OK  ${rel} (${doc.actions.length} steps${doc.tags.length ? `, tags: ${doc.tags.join(',')}` : ''})`);
      continue;
    }
    for (const issue of issues) {
      const line = `${issue.severity === 'error' ? 'ERR' : 'WARN'} ${rel}:${issue.line} ${issue.message}`;
      if (issue.severity === 'error') {
        printErr(line);
        errors += 1;
      } else {
        println(line);
      }
      if (issue.raw) println(`     → ${issue.raw}`);
    }
  }

  if (target === 'all') {
    const secretCode = await cmdLint(['secrets']);
    if (secretCode !== 0) errors += 1;
  }

  return errors > 0 ? 1 : 0;
}
