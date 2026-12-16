import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

export interface SecretScanHit {
  readonly file: string;
  readonly line: number;
  readonly rule: string;
  readonly excerpt: string;
}

const RULES: Array<{ id: string; re: RegExp }> = [
  { id: 'aws-key', re: /AKIA[0-9A-Z]{16}/ },
  { id: 'generic-password', re: /password\s*[:=]\s*['"][^'"]{8,}['"]/i },
  { id: 'generic-secret', re: /secret\s*[:=]\s*['"][^'"]{8,}['"]/i },
  { id: 'generic-token', re: /(?:api[_-]?token|bearer)\s*[:=]\s*['"][A-Za-z0-9._\-]{12,}['"]/i },
  { id: 'private-key', re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
];

export async function scanForSecrets(
  root: string,
  relativePaths: string[],
): Promise<SecretScanHit[]> {
  const hits: SecretScanHit[] = [];
  for (const rel of relativePaths) {
    const file = path.join(root, rel);
    let content: string;
    try {
      content = await readFile(file, 'utf8');
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]!;
      for (const rule of RULES) {
        if (rule.re.test(line)) {
          hits.push({
            file: rel,
            line: i + 1,
            rule: rule.id,
            excerpt: line.trim().slice(0, 120),
          });
        }
      }
    }
  }
  return hits;
}

export async function scanProjectSecrets(projectRoot: string): Promise<SecretScanHit[]> {
  const candidates = [
    path.join('.uqe', 'config.yaml'),
    path.join('.uqe', 'config.yml'),
  ];
  // also scan recent evidence json (not binaries)
  try {
    const evidence = path.join(projectRoot, '.uqe', 'evidence');
    const top = await readdir(evidence, { withFileTypes: true });
    for (const entry of top.slice(0, 5)) {
      if (!entry.isDirectory()) continue;
      const files = await readdir(path.join(evidence, entry.name));
      for (const f of files) {
        if (f.endsWith('.json') || f.endsWith('.txt') || f.endsWith('.md')) {
          candidates.push(path.join('.uqe', 'evidence', entry.name, f));
        }
      }
    }
  } catch {
    // no evidence yet
  }
  return scanForSecrets(projectRoot, candidates);
}
