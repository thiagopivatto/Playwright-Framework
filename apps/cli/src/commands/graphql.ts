import {
  loadProjectConfig,
  projectConfigExists,
} from '@uqe/configuration';
import { diffJson, formatJsonDiff } from '@uqe/core';
import { getFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

export async function cmdGraphql(argv: string[]): Promise<number> {
  const projectRoot = await activeProjectRoot();
  if (!(await projectConfigExists(projectRoot))) {
    printErr('No project found.');
    return 1;
  }
  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    printErr(loaded.error.message);
    return 1;
  }
  const config = loaded.value.config;
  const env = config.environments[config.activeEnvironment];
  const endpoint =
    getFlag(argv, 'url') ??
    (typeof config.engines['graphql']?.['endpoint'] === 'string'
      ? String(config.engines['graphql']!['endpoint'])
      : undefined) ??
    (env?.apiBaseUrl ? `${env.apiBaseUrl.replace(/\/$/, '')}/graphql` : undefined);

  const query = getFlag(argv, 'query') ?? '{ __typename }';
  const expectJson = getFlag(argv, 'expect-json');

  if (!endpoint) {
    printErr('GraphQL endpoint required (--url or engines.graphql.endpoint / apiBaseUrl)');
    return 1;
  }

  println(`GraphQL: ${endpoint}`);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query }),
  });
  const body = await response.json().catch(() => ({}));
  println(`HTTP ${response.status}`);
  println(JSON.stringify(body, null, 2));

  if (expectJson) {
    let expected: unknown;
    try {
      expected = JSON.parse(expectJson);
    } catch {
      printErr('--expect-json must be valid JSON');
      return 1;
    }
    const diffs = diffJson(expected, body);
    if (diffs.length > 0) {
      printErr('JSON diff:');
      printErr(formatJsonDiff(diffs));
      return 1;
    }
    println('JSON expectation matched');
  }

  return response.ok ? 0 : 1;
}
