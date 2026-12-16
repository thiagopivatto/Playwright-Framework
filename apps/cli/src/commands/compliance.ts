import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

const WCAG_SMOKE = `# Compliance — WCAG smoke
@compliance @a11y

1. Open /
2. Expect accessible
3. Expect title contains 
`;

const OWASP_SMOKE = `# Compliance — OWASP smoke notes
@compliance @security

1. Open /
2. Expect title contains 
# Manual/API follow-ups (document in CI):
# - No secrets in HTML source
# - HTTPS redirect
# - Security headers (CSP, X-Frame-Options)
`;

export async function cmdCompliance(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'generate';
  if (sub !== 'generate' && sub !== 'pack') {
    printErr('Usage: uqe compliance generate');
    return 2;
  }

  const projectRoot = await activeProjectRoot();
  const dir = path.join(projectRoot, 'tests', 'nl', 'compliance');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'wcag-smoke.md'), WCAG_SMOKE, 'utf8');
  await writeFile(path.join(dir, 'owasp-smoke.md'), OWASP_SMOKE, 'utf8');
  await writeFile(
    path.join(dir, 'CHECKLIST.md'),
    `# Compliance pack

## WCAG (smoke)
- [ ] Run \`uqe run nl tests/nl/compliance/wcag-smoke.md\`
- [ ] Fix empty buttons / missing image alts reported by Expect accessible

## OWASP (smoke)
- [ ] HTTPS only on staging/prod
- [ ] No credentials in config.yaml (use \`.uqe/secrets/\`)
- [ ] \`uqe lint secrets\` clean
- [ ] DB allowWrite=false outside controlled fixtures
`,
    'utf8',
  );

  println(`Wrote compliance pack under ${path.relative(process.cwd(), dir)}`);
  return 0;
}
