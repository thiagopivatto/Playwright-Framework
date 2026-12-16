import { mkdir, writeFile, access, cp } from 'node:fs/promises';
import path from 'node:path';
import {
  listProjectSlugs,
  projectDir,
  readActiveProjectSlug,
  setActiveProjectSlug,
} from '@uqe/configuration';
import { getFlag, hasFlag } from '../args.js';
import { printErr, println, slugify } from '../io.js';
import { repoRoot } from '../project-root.js';

const TEMPLATES = ['basic', 'shop', 'saas', 'api-only'] as const;

function templateConfig(
  name: string,
  slug: string,
  url: string,
  apiUrl: string,
  template: string,
): string {
  const isApiOnly = template === 'api-only';
  return `# Universal QE — project: ${slug}
project:
  name: ${JSON.stringify(name)}
  slug: ${slug}
  application: ${JSON.stringify(name)}
  template: ${template}
defaultEngine: ${isApiOnly ? 'api' : 'playwright'}
activeEnvironment: local
environments:
  local:
    baseUrl: ${url.endsWith('/') ? url : `${url}/`}
    apiBaseUrl: ${apiUrl.replace(/\/$/, '')}
    variables: {}
    secrets: []
  staging:
    baseUrl: ${url.endsWith('/') ? url : `${url}/`}
    apiBaseUrl: ${apiUrl.replace(/\/$/, '')}
    variables: {}
    secrets: []
execution:
  retries: 1
  retryFlakyOnly: true
  stepTimeoutMs: 15000
reporting:
  formats: [json, html, junit]
  stepTimeline: true
policy:
  blockHeadedInProd: true
  blockWriteInProd: true
quarantine:
  enabled: false
  threshold: 0.4
auth: {}
engines:
  playwright:
    browser: chromium
    headless: true
    screenshotOnFinish: true
  api:
    timeoutMs: 30000
  database:
    driver: sqlite
    database: .uqe/data/local.db
    allowWrite: false
    timeoutMs: 15000
    allowedSchemas: []
ai:
  enabled: false
`;
}

function smokeNl(name: string, template: string): string {
  if (template === 'api-only') {
    return `# API smoke
@smoke @api

1. GET /get expecting 200
`;
  }
  if (template === 'shop') {
    return `# Shop smoke
@smoke @shop

1. Open /
2. Expect title contains ${name.split(' ')[0] ?? 'Shop'}
3. Scroll down
4. Expect accessible
`;
  }
  if (template === 'saas') {
    return `# SaaS smoke
@smoke @saas

1. Open /
2. Expect title contains ${name.split(' ')[0] ?? 'App'}
3. Wait 200 ms
4. Expect accessible
`;
  }
  return `# Smoke
@smoke

1. Open /
2. Expect title contains ${name.split(' ')[0] ?? 'App'}
`;
}

export async function cmdProject(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'list';
  const root = repoRoot();

  if (sub === 'list') {
    const slugs = await listProjectSlugs(root);
    const active = await readActiveProjectSlug(root);
    if (slugs.length === 0) {
      println('No projects yet. Create one:');
      println('  uqe project create --name "My App" --url https://example.com');
      return 0;
    }
    println('Projects');
    println('────────');
    for (const slug of slugs) {
      if (slug === '_shared') continue;
      println(`${slug === active ? '*' : ' '} ${slug}`);
    }
    return 0;
  }

  if (sub === 'use') {
    const slug = argv[1];
    if (!slug) {
      printErr('Usage: uqe project use <slug>');
      return 2;
    }
    try {
      await access(projectDir(root, slug));
    } catch {
      printErr(`Project not found: ${slug}`);
      return 1;
    }
    await setActiveProjectSlug(root, slug);
    println(`Active project: ${slug}`);
    return 0;
  }

  if (sub === 'create') {
    const name = getFlag(argv, 'name') ?? 'My App';
    const slug = getFlag(argv, 'slug') ?? slugify(name);
    const url = getFlag(argv, 'url') ?? 'https://example.com/';
    const apiUrl = getFlag(argv, 'api-url') ?? 'https://httpbin.org';
    const templateRaw = (getFlag(argv, 'template') ?? 'basic').toLowerCase();
    const template = TEMPLATES.includes(templateRaw as (typeof TEMPLATES)[number])
      ? templateRaw
      : 'basic';
    const dir = projectDir(root, slug);

    try {
      await access(dir);
      if (!hasFlag(argv, 'force')) {
        printErr(`Project already exists: ${slug} (use --force)`);
        return 1;
      }
    } catch {
      // ok
    }

    // Copy official template if present
    const templateDir = path.join(root, 'examples', 'templates', `project-${template}`);
    try {
      await access(templateDir);
      await cp(templateDir, dir, { recursive: true, force: true });
    } catch {
      await mkdir(path.join(dir, '.uqe'), { recursive: true });
      await mkdir(path.join(dir, 'tests', 'web'), { recursive: true });
      await mkdir(path.join(dir, 'tests', 'api'), { recursive: true });
      await mkdir(path.join(dir, 'tests', 'nl'), { recursive: true });
      await mkdir(path.join(dir, 'fixtures'), { recursive: true });
      await mkdir(path.join(dir, 'ai'), { recursive: true });
    }

    await mkdir(path.join(dir, '.uqe'), { recursive: true });
    await mkdir(path.join(dir, 'tests', 'nl'), { recursive: true });
    await mkdir(path.join(dir, 'fixtures'), { recursive: true });
    await mkdir(path.join(dir, 'ai'), { recursive: true });

    await writeFile(
      path.join(dir, '.uqe', 'config.yaml'),
      templateConfig(name, slug, url, apiUrl, template),
      'utf8',
    );
    await writeFile(
      path.join(dir, 'README.md'),
      `# ${name}\n\nTemplate: \`${template}\`\n\nTests: \`tests/\` (TS) and \`tests/nl/\` (natural language).\nFixtures: \`fixtures/\`.\nAI prompts: \`ai/\`.\n`,
      'utf8',
    );
    await writeFile(path.join(dir, 'tests', 'nl', 'smoke.md'), smokeNl(name, template), 'utf8');
    await writeFile(
      path.join(dir, 'fixtures', 'users.json'),
      `${JSON.stringify([{ email: 'demo@example.com', role: 'user' }], null, 2)}\n`,
      'utf8',
    );
    await writeFile(
      path.join(dir, 'ai', 'prompts.md'),
      `# Prompt pack — ${name}\n\nVersion: 1\n\n## Generate test\nRewrite NL steps into idiomatic Playwright TypeScript. Return code only.\n\n## Explain failure\nClassify as application / automation / environment. Be concise.\n`,
      'utf8',
    );

    // Ensure shared folder exists for inheritance
    const shared = path.join(root, 'projects', '_shared');
    try {
      await access(path.join(shared, 'uqe.yaml'));
    } catch {
      await mkdir(shared, { recursive: true });
      await writeFile(
        path.join(shared, 'uqe.yaml'),
        `# Shared defaults for all projects (override per app)\nexecution:\n  retryFlakyOnly: true\npolicy:\n  blockHeadedInProd: true\n  blockWriteInProd: true\n`,
        'utf8',
      );
    }

    await setActiveProjectSlug(root, slug);
    println(`Created projects/${slug} (template: ${template})`);
    println(`Active project: ${slug}`);
    return 0;
  }

  printErr(
    'Usage: uqe project list | use <slug> | create --name … --url … [--template shop|saas|api-only]',
  );
  return 2;
}
