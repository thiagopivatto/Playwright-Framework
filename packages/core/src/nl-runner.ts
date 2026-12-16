/**
 * Zero-AI natural-language step runner.
 * Parses numbered/bullet/Gherkin English (and optional PT aliases) steps.
 * Fast path — no network, no model.
 */

export type NlAction =
  | { kind: 'open'; path: string }
  | { kind: 'click'; text: string }
  | { kind: 'fill'; field: string; value: string }
  | { kind: 'select'; field: string; value: string }
  | { kind: 'hover'; text: string }
  | { kind: 'scroll'; direction: 'down' | 'up' | 'top' | 'bottom' }
  | { kind: 'wait'; ms?: number; text?: string }
  | { kind: 'press'; key: string }
  | { kind: 'upload'; field: string; file: string }
  | { kind: 'within_iframe'; name: string }
  | { kind: 'expect_url'; contains: string }
  | { kind: 'expect_title'; contains: string }
  | { kind: 'expect_text'; text: string }
  | { kind: 'expect_accessible' }
  | { kind: 'api_get'; path: string; status?: number }
  | { kind: 'api_post'; path: string; body?: string; status?: number }
  | { kind: 'graphql'; query: string }
  | { kind: 'db_query'; sql: string }
  | { kind: 'unknown'; raw: string };

export interface NlDocument {
  readonly tags: string[];
  readonly title?: string;
  readonly actions: NlAction[];
  readonly dataRows: ReadonlyArray<Record<string, string>>;
}

const STEP_LINE = /^\s*(?:\d+[.)]\s+|[-*]\s+|(?:Given|When|Then|And|But)\s+)?(.+?)\s*$/i;
const TAG_LINE = /^\s*@[\w.-]+(?:\s+@[\w.-]+)*\s*$/;

/** Optional Portuguese aliases → English canonical phrases before parsing */
const PT_ALIASES: Array<[RegExp, string]> = [
  [/^abrir\s+/i, 'open '],
  [/^ir para\s+/i, 'go to '],
  [/^navegar para\s+/i, 'navigate to '],
  [/^clicar\s+(?:em\s+|no\s+|na\s+)?/i, 'click '],
  [/^preencher\s+/i, 'fill '],
  [/^digitar\s+/i, 'type '],
  [/^selecionar\s+/i, 'select '],
  [/^esperar\s+/i, 'wait '],
  [/^aguardar\s+/i, 'wait '],
  [/^rolar\s+/i, 'scroll '],
  [/^passar o mouse\s+(?:em\s+|sobre\s+)?/i, 'hover '],
  [/^pressionar\s+/i, 'press '],
  [/^enviar arquivo\s+/i, 'upload '],
  [/^esperar(?:\s+ver)?\s+(?:texto\s+)?/i, 'expect text '],
  [/^esperar título\s+(?:contenha|contém|contains)\s+/i, 'expect title contains '],
  [/^esperar url\s+(?:contenha|contém|contains)\s+/i, 'expect url contains '],
  [/^esperar acessível$/i, 'expect accessible'],
];

export function normalizeNlLocale(text: string): string {
  let out = text.trim();
  for (const [re, replacement] of PT_ALIASES) {
    if (re.test(out)) {
      out = out.replace(re, replacement);
      break;
    }
  }
  return out;
}

export function extractNlTags(markdown: string): string[] {
  const tags = new Set<string>();
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!TAG_LINE.test(trimmed) && !trimmed.startsWith('Tags:')) continue;
    const parts = trimmed.startsWith('Tags:')
      ? trimmed.slice(5).trim().split(/\s+/)
      : trimmed.split(/\s+/);
    for (const part of parts) {
      const tag = part.replace(/^@/, '').toLowerCase();
      if (tag) tags.add(tag);
    }
  }
  return [...tags].sort();
}

export function parseNlDataTable(markdown: string): Record<string, string>[] {
  const lines = markdown
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') && l.endsWith('|') && !/^\|?\s*-+/.test(l.replace(/\|/g, '')));
  if (lines.length < 2) return [];

  const splitRow = (line: string) =>
    line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());

  const headers = splitRow(lines[0]!);
  if (headers.length === 0) return [];

  const rows: Record<string, string>[] = [];
  for (const line of lines.slice(1)) {
    // skip separator rows like |---|---|
    if (/^[\s|:-]+$/.test(line)) continue;
    const cells = splitRow(line);
    if (cells.every((c) => /^-+$/.test(c))) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

export function parseNlDocument(markdown: string): NlDocument {
  const tags = extractNlTags(markdown);
  const dataRows = parseNlDataTable(markdown);
  const titleLine = markdown
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('# '));
  const title = titleLine ? titleLine.slice(2).trim() : undefined;
  const actions = parseNlSteps(markdown);
  return { tags, ...(title ? { title } : {}), actions, dataRows };
}

export function parseNlSteps(markdown: string): NlAction[] {
  const lines = markdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !line.startsWith('#') &&
        !line.startsWith('```') &&
        !TAG_LINE.test(line) &&
        !line.startsWith('Tags:') &&
        !(line.startsWith('|') && line.endsWith('|')),
    );

  const actions: NlAction[] = [];
  for (const line of lines) {
    const match = STEP_LINE.exec(line);
    const text = normalizeNlLocale((match?.[1] ?? line).trim());
    actions.push(parseStep(text));
  }
  return actions;
}

function parseStep(text: string): NlAction {
  const open = /^(?:open|go to|navigate to|visit)\s+(.+)$/i.exec(text);
  if (open) return { kind: 'open', path: stripQuotes(open[1]!) };

  const click = /^(?:click|tap)\s+(?:on\s+)?(?:the\s+)?(?:button\s+|link\s+)?(.+)$/i.exec(text);
  if (click) return { kind: 'click', text: stripQuotes(click[1]!) };

  const hover = /^(?:hover|mouse over)\s+(?:on\s+)?(?:the\s+)?(.+)$/i.exec(text);
  if (hover) return { kind: 'hover', text: stripQuotes(hover[1]!) };

  const select =
    /^(?:select|choose)\s+(.+?)\s+(?:as|with|=|from)\s+(.+)$/i.exec(text) ||
    /^(?:select|choose)\s+["'](.+?)["']\s+(?:in|for)\s+["'](.+?)["']$/i.exec(text);
  if (select) {
    if (/in|for/i.test(text) && select[2]) {
      return { kind: 'select', field: stripQuotes(select[2]!), value: stripQuotes(select[1]!) };
    }
    return { kind: 'select', field: stripQuotes(select[1]!), value: stripQuotes(select[2]!) };
  }

  const fill =
    /^(?:fill|type|enter)\s+(.+?)\s+(?:with|as|=)\s+(.+)$/i.exec(text) ||
    /^(?:fill|type|enter)\s+["'](.+?)["']\s+(?:into|in)\s+["'](.+?)["']$/i.exec(text);
  if (fill) {
    if (/into|in/i.test(text) && fill[2]) {
      return { kind: 'fill', field: stripQuotes(fill[2]!), value: stripQuotes(fill[1]!) };
    }
    return { kind: 'fill', field: stripQuotes(fill[1]!), value: stripQuotes(fill[2]!) };
  }

  const upload = /^(?:upload|attach)\s+(.+?)\s+(?:to|into|in)\s+(.+)$/i.exec(text);
  if (upload) return { kind: 'upload', file: stripQuotes(upload[1]!), field: stripQuotes(upload[2]!) };

  const press = /^(?:press|hit|keydown)\s+(.+)$/i.exec(text);
  if (press) return { kind: 'press', key: stripQuotes(press[1]!) };

  const scroll = /^scroll\s+(down|up|to\s+top|to\s+bottom|top|bottom)$/i.exec(text);
  if (scroll) {
    const d = scroll[1]!.toLowerCase().replace(/^to\s+/, '');
    const direction =
      d === 'up' ? 'up' : d === 'top' ? 'top' : d === 'bottom' ? 'bottom' : 'down';
    return { kind: 'scroll', direction };
  }

  const waitMs = /^wait\s+(\d+)\s*(ms|s|seconds?)?$/i.exec(text);
  if (waitMs) {
    const n = Number(waitMs[1]);
    const unit = (waitMs[2] ?? 'ms').toLowerCase();
    const ms = unit.startsWith('s') ? n * 1000 : n;
    return { kind: 'wait', ms };
  }

  const waitFor = /^wait\s+(?:for\s+)?(?:text\s+)?(.+)$/i.exec(text);
  if (waitFor && !/^wait\s+\d+/i.test(text)) {
    return { kind: 'wait', text: stripQuotes(waitFor[1]!) };
  }

  const iframe = /^(?:within|inside|switch to)\s+iframe\s+(.+)$/i.exec(text);
  if (iframe) return { kind: 'within_iframe', name: stripQuotes(iframe[1]!) };

  const expectUrl = /^expect\s+(?:url|page)\s+(?:to\s+)?(?:contain|contains|includes)\s+(.+)$/i.exec(
    text,
  );
  if (expectUrl) return { kind: 'expect_url', contains: stripQuotes(expectUrl[1]!) };

  const expectTitle = /^expect\s+title\s+(?:to\s+)?(?:contain|contains|includes)\s+(.+)$/i.exec(
    text,
  );
  if (expectTitle) return { kind: 'expect_title', contains: stripQuotes(expectTitle[1]!) };

  const expectAccessible = /^expect\s+(?:accessible|accessibility|a11y)$/i.exec(text);
  if (expectAccessible) return { kind: 'expect_accessible' };

  const expectText = /^expect\s+(?:to\s+see|text|visible)\s+(.+)$/i.exec(text);
  if (expectText) return { kind: 'expect_text', text: stripQuotes(expectText[1]!) };

  const apiPost =
    /^(?:post|put|patch)\s+(\/\S+)(?:\s+with\s+(.+?))?(?:\s+expect(?:ing)?\s+(\d{3}))?$/i.exec(
      text,
    );
  if (apiPost) {
    return {
      kind: 'api_post',
      path: apiPost[1]!,
      ...(apiPost[2] ? { body: stripQuotes(apiPost[2]) } : {}),
      ...(apiPost[3] ? { status: Number(apiPost[3]) } : {}),
    };
  }

  const apiGet = /^(?:get|call|request)\s+(\/\S+)(?:\s+expect(?:ing)?\s+(\d{3}))?$/i.exec(text);
  if (apiGet) {
    return {
      kind: 'api_get',
      path: apiGet[1]!,
      ...(apiGet[2] ? { status: Number(apiGet[2]) } : {}),
    };
  }

  const gql = /^(?:graphql|gql)\s+(.+)$/i.exec(text);
  if (gql) return { kind: 'graphql', query: stripQuotes(gql[1]!) };

  const db = /^(?:query|run sql|sql)\s+(.+)$/i.exec(text);
  if (db) return { kind: 'db_query', sql: stripQuotes(db[1]!) };

  return { kind: 'unknown', raw: text };
}

function stripQuotes(value: string): string {
  return value.trim().replace(/^["']|["']$/g, '');
}

/** Substitute {{var}} placeholders from a data row */
export function applyNlDataRow(actions: NlAction[], row: Record<string, string>): NlAction[] {
  const sub = (value: string) =>
    value.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, key: string) => row[key] ?? '');

  return actions.map((action) => {
    switch (action.kind) {
      case 'open':
        return { ...action, path: sub(action.path) };
      case 'click':
      case 'hover':
      case 'expect_text':
        return { ...action, text: sub(action.text) };
      case 'fill':
      case 'select':
        return { ...action, field: sub(action.field), value: sub(action.value) };
      case 'upload':
        return { ...action, field: sub(action.field), file: sub(action.file) };
      case 'wait':
        return {
          ...action,
          ...(action.text ? { text: sub(action.text) } : {}),
        };
      case 'press':
        return { ...action, key: sub(action.key) };
      case 'within_iframe':
        return { ...action, name: sub(action.name) };
      case 'expect_url':
      case 'expect_title':
        return { ...action, contains: sub(action.contains) };
      case 'api_get':
        return { ...action, path: sub(action.path) };
      case 'api_post':
        return {
          ...action,
          path: sub(action.path),
          ...(action.body ? { body: sub(action.body) } : {}),
        };
      case 'graphql':
        return { ...action, query: sub(action.query) };
      case 'db_query':
        return { ...action, sql: sub(action.sql) };
      case 'unknown':
        return { ...action, raw: sub(action.raw) };
      default:
        return action;
    }
  });
}

export interface NlLintIssue {
  readonly line: number;
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly raw: string;
}

export function lintNlMarkdown(markdown: string): NlLintIssue[] {
  const issues: NlLintIssue[] = [];
  const lines = markdown.split(/\r?\n/);
  let stepCount = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    if (
      !line ||
      line.startsWith('#') ||
      line.startsWith('```') ||
      TAG_LINE.test(line) ||
      line.startsWith('Tags:') ||
      (line.startsWith('|') && line.endsWith('|'))
    ) {
      continue;
    }
    const match = STEP_LINE.exec(line);
    const text = normalizeNlLocale((match?.[1] ?? line).trim());
    const action = parseStep(text);
    stepCount += 1;
    if (action.kind === 'unknown') {
      issues.push({
        line: i + 1,
        severity: 'error',
        message: `Unrecognized NL step. Supported: open, click, fill, select, hover, scroll, wait, press, upload, within iframe, expect *, GET/POST, graphql, sql`,
        raw: text,
      });
    }
  }

  if (stepCount === 0) {
    issues.push({
      line: 1,
      severity: 'warning',
      message: 'No executable NL steps found',
      raw: '',
    });
  }

  return issues;
}

export function nlDocumentMatchesTags(doc: NlDocument, required: string[]): boolean {
  if (required.length === 0) return true;
  const have = new Set(doc.tags.map((t) => t.toLowerCase()));
  return required.every((t) => have.has(t.toLowerCase().replace(/^@/, '')));
}

export function nlActionsToTypescript(name: string, actions: NlAction[]): string {
  const body = actions
    .map((action, index) => {
      switch (action.kind) {
        case 'open':
          return `  // ${index + 1}. open\n  await page.goto(${JSON.stringify(action.path)});`;
        case 'click':
          return `  // ${index + 1}. click\n  await page.getByText(${JSON.stringify(action.text)}).first().click();`;
        case 'fill':
          return `  // ${index + 1}. fill\n  await page.getByLabel(${JSON.stringify(action.field)}).fill(${JSON.stringify(action.value)});`;
        case 'select':
          return `  // ${index + 1}. select\n  await page.getByLabel(${JSON.stringify(action.field)}).selectOption(${JSON.stringify(action.value)});`;
        case 'hover':
          return `  // ${index + 1}. hover\n  await page.getByText(${JSON.stringify(action.text)}).first().hover();`;
        case 'scroll':
          return `  // ${index + 1}. scroll\n  await page.evaluate((d) => { if (d==='top') window.scrollTo(0,0); else if (d==='bottom') window.scrollTo(0,document.body.scrollHeight); else window.scrollBy(0, d==='up'?-400:400); }, ${JSON.stringify(action.direction)});`;
        case 'wait':
          if (action.ms != null) {
            return `  // ${index + 1}. wait\n  await page.waitForTimeout(${action.ms});`;
          }
          return `  // ${index + 1}. wait for text\n  await page.getByText(${JSON.stringify(action.text ?? '')}).first().waitFor({ state: 'visible' });`;
        case 'press':
          return `  // ${index + 1}. press\n  await page.keyboard.press(${JSON.stringify(action.key)});`;
        case 'upload':
          return `  // ${index + 1}. upload\n  await page.getByLabel(${JSON.stringify(action.field)}).setInputFiles(${JSON.stringify(action.file)});`;
        case 'within_iframe':
          return `  // ${index + 1}. iframe — scope manually\n  // const frame = page.frameLocator(${JSON.stringify(`iframe[name="${action.name}"], iframe#${action.name}`)});`;
        case 'expect_url':
          return `  // ${index + 1}. expect url\n  expect(page.url()).toContain(${JSON.stringify(action.contains)});`;
        case 'expect_title':
          return `  // ${index + 1}. expect title\n  expect(await page.title()).toContain(${JSON.stringify(action.contains)});`;
        case 'expect_text':
          return `  // ${index + 1}. expect text\n  await expect(page.getByText(${JSON.stringify(action.text)}).first()).toBeVisible();`;
        case 'expect_accessible':
          return `  // ${index + 1}. expect accessible — run axe via uqe run nl`;
        case 'api_get':
          return `  // ${index + 1}. api get — run via: uqe run api --path ${action.path}`;
        case 'api_post':
          return `  // ${index + 1}. api post — run via: uqe run api --method POST --path ${action.path}`;
        case 'graphql':
          return `  // ${index + 1}. graphql — run via: uqe run graphql`;
        case 'db_query':
          return `  // ${index + 1}. db — run via: uqe run db --query ${JSON.stringify(action.sql)}`;
        default:
          return `  // TODO: unsupported NL step: ${JSON.stringify(action.raw)}`;
      }
    })
    .join('\n\n');

  return `import { test, expect } from '@playwright/test';

test(${JSON.stringify(name)}, async ({ page }) => {
${body || '  // empty'}
});
`;
}

/** Generate a minimal Page Object class from NL actions */
export function nlActionsToPageObject(className: string, actions: NlAction[]): string {
  const methods: string[] = [];
  const seen = new Set<string>();

  for (const action of actions) {
    if (action.kind === 'click') {
      const id = toIdent(`click_${action.text}`);
      if (seen.has(id)) continue;
      seen.add(id);
      methods.push(
        `  async ${id}() {\n    await this.page.getByText(${JSON.stringify(action.text)}).first().click();\n  }`,
      );
    } else if (action.kind === 'fill') {
      const id = toIdent(`fill_${action.field}`);
      if (seen.has(id)) continue;
      seen.add(id);
      methods.push(
        `  async ${id}(value: string) {\n    await this.page.getByLabel(${JSON.stringify(action.field)}).fill(value);\n  }`,
      );
    } else if (action.kind === 'open') {
      const id = 'goto';
      if (seen.has(id)) continue;
      seen.add(id);
      methods.push(
        `  async goto(path = ${JSON.stringify(action.path)}) {\n    await this.page.goto(path);\n  }`,
      );
    }
  }

  return `import type { Page } from '@playwright/test';

/** Auto-generated Page Object — refine selectors as needed */
export class ${className} {
  constructor(private readonly page: Page) {}

${methods.join('\n\n') || '  // no reusable actions detected'}
}
`;
}

function toIdent(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || 'action';
}
