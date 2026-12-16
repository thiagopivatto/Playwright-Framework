import { describe, expect, it } from 'vitest';
import {
  applyNlDataRow,
  extractNlTags,
  lintNlMarkdown,
  parseNlDocument,
  parseNlSteps,
} from './nl-runner.js';

describe('parseNlSteps', () => {
  it('parses common English steps without AI', () => {
    const actions = parseNlSteps(`# Smoke
1. Open /
2. Click "About"
3. Expect title contains Pivatto
4. GET /get expecting 200
`);
    expect(actions[0]).toEqual({ kind: 'open', path: '/' });
    expect(actions[1]).toEqual({ kind: 'click', text: 'About' });
    expect(actions[2]).toEqual({ kind: 'expect_title', contains: 'Pivatto' });
    expect(actions[3]).toMatchObject({ kind: 'api_get', path: '/get', status: 200 });
  });

  it('parses expanded vocab and Gherkin', () => {
    const actions = parseNlSteps(`
Given open /
When scroll down
And wait 100 ms
Then expect accessible
And press Enter
`);
    expect(actions.map((a) => a.kind)).toEqual([
      'open',
      'scroll',
      'wait',
      'expect_accessible',
      'press',
    ]);
  });

  it('supports PT aliases', () => {
    const actions = parseNlSteps('1. Abrir /\n2. Clicar About');
    expect(actions[0]).toEqual({ kind: 'open', path: '/' });
    expect(actions[1]).toEqual({ kind: 'click', text: 'About' });
  });
});

describe('tags and data tables', () => {
  it('extracts tags and data rows', () => {
    const md = `@smoke @regression
# Login

| user | pass |
| --- | --- |
| a@x.com | secret |

1. Fill email with {{user}}
2. Fill password with {{pass}}
`;
    expect(extractNlTags(md)).toEqual(['regression', 'smoke']);
    const doc = parseNlDocument(md);
    expect(doc.dataRows).toEqual([{ user: 'a@x.com', pass: 'secret' }]);
    const applied = applyNlDataRow(doc.actions, doc.dataRows[0]!);
    expect(applied[0]).toMatchObject({ kind: 'fill', value: 'a@x.com' });
  });
});

describe('lintNlMarkdown', () => {
  it('flags unknown steps', () => {
    const issues = lintNlMarkdown('1. Open /\n2. Dance wildly');
    expect(issues.some((i) => i.severity === 'error' && i.raw.includes('Dance'))).toBe(true);
  });
});
