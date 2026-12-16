import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PROJECT_CONFIG_DIR, PROJECT_CONFIG_FILE } from '@uqe/configuration';
import { getFlag, hasFlag } from '../args.js';
import { ask, printErr, println, slugify } from '../io.js';

function buildConfigYaml(options: {
  name: string;
  slug: string;
  application: string;
  baseUrl: string;
  apiBaseUrl: string;
  browser: string;
  headless: boolean;
}): string {
  return `# Universal QE — local project config
# Tip: uqe config set --url https://your-site.com

project:
  name: ${JSON.stringify(options.name)}
  slug: ${options.slug}
  application: ${JSON.stringify(options.application)}

defaultEngine: playwright
activeEnvironment: local

environments:
  local:
    baseUrl: ${options.baseUrl}
    apiBaseUrl: ${options.apiBaseUrl}
    variables: {}

engines:
  playwright:
    browser: ${options.browser}
    headless: ${options.headless}
    screenshotOnFinish: true
  api:
    timeoutMs: 30000
  database:
    driver: sqlite
    database: .uqe/data/local.db
    allowWrite: false
    timeoutMs: 15000

ai:
  enabled: false
`;
}

function buildProjectReadme(name: string, baseUrl: string, apiBaseUrl: string): string {
  return `# ${name}

Test project created with **Universal QE**.

## Configured targets

- Web: \`${baseUrl}\`
- API: \`${apiBaseUrl}\`
- Database: SQLite at \`.uqe/data/local.db\` (read-only by default)
- Engines: Playwright + API + Database

## Run

\`\`\`bash
npm run uqe -- config show
npm run uqe -- run
npm run uqe -- run api
npm run uqe -- run db
npm run uqe -- run all
\`\`\`

## Change targets

\`\`\`bash
npm run uqe -- config set --url https://my-app.com
npm run uqe -- config set --api-url https://api.my-app.com
npm run uqe -- config set --db-file .uqe/data/local.db
\`\`\`
`;
}

export async function cmdInit(argv: string[]): Promise<number> {
  const cwd = process.cwd();
  const configDir = path.join(cwd, PROJECT_CONFIG_DIR);
  const configPath = path.join(configDir, PROJECT_CONFIG_FILE);

  try {
    await access(configPath);
    if (!hasFlag(argv, 'force')) {
      printErr('A project already exists here (.uqe/config.yaml).');
      printErr('Use --force to overwrite, or: uqe config set --url ...');
      return 1;
    }
  } catch {
    // new project
  }

  const nonInteractive = hasFlag(argv, 'yes') || hasFlag(argv, 'non-interactive');

  let name = getFlag(argv, 'name') ?? '';
  let application = getFlag(argv, 'app') ?? getFlag(argv, 'application') ?? '';
  let baseUrl = getFlag(argv, 'url') ?? '';
  let apiBaseUrl = getFlag(argv, 'api-url') ?? '';
  let browser = getFlag(argv, 'browser') ?? 'chromium';
  let headless = !hasFlag(argv, 'headed');

  if (!nonInteractive) {
    println('');
    println('Configure your local test project.');
    println('Press Enter to accept the default value.');
    println('');
    name = (await ask('Project name', name || 'My Project')) || 'My Project';
    application =
      (await ask('Application / site name', application || name)) || name;
    baseUrl =
      (await ask('Web URL (https://...)', baseUrl || 'https://example.com/')) ||
      'https://example.com/';
    apiBaseUrl =
      (await ask('API base URL (https://...)', apiBaseUrl || 'https://httpbin.org')) ||
      'https://httpbin.org';
    browser = (await ask('Browser (chromium, firefox, webkit)', browser)) || 'chromium';
    const headlessAnswer = await ask('Run headless? (yes/no)', 'yes');
    headless = !/^n(o)?$/i.test(headlessAnswer.trim());
  } else {
    name = name || 'My Project';
    application = application || name;
    baseUrl = baseUrl || 'https://example.com/';
    apiBaseUrl = apiBaseUrl || 'https://httpbin.org';
  }

  if (!/^https?:\/\//i.test(baseUrl) || !/^https?:\/\//i.test(apiBaseUrl)) {
    printErr('URLs must start with http:// or https://');
    return 1;
  }
  if (!baseUrl.endsWith('/')) {
    baseUrl = `${baseUrl}/`;
  }

  const slug = slugify(getFlag(argv, 'slug') ?? name) || 'my-project';
  if (!['chromium', 'firefox', 'webkit'].includes(browser)) {
    printErr('Invalid browser. Use: chromium, firefox, or webkit');
    return 1;
  }

  await mkdir(configDir, { recursive: true });
  await mkdir(path.join(cwd, 'tests', 'web'), { recursive: true });
  await mkdir(path.join(cwd, 'tests', 'api'), { recursive: true });
  await writeFile(
    configPath,
    buildConfigYaml({ name, slug, application, baseUrl, apiBaseUrl, browser, headless }),
    'utf8',
  );
  await writeFile(path.join(cwd, 'PROJECT.md'), buildProjectReadme(name, baseUrl, apiBaseUrl), 'utf8');

  println('');
  println('Project created.');
  println(`  Config: ${path.relative(cwd, configPath)}`);
  println(`  App:    ${application}`);
  println(`  Web:    ${baseUrl}`);
  println(`  API:    ${apiBaseUrl}`);
  println('');
  println('Next:');
  println('  npm run uqe -- config show');
  println('  npm run uqe -- run');
  println('  npm run uqe -- run api');
  println('');
  return 0;
}
