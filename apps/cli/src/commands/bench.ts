import { performance } from 'node:perf_hooks';
import { parseNlSteps } from '@uqe/core';
import { println } from '../io.js';

export async function cmdBench(_argv: string[]): Promise<number> {
  const sample = `# Bench
@smoke
1. Open /
2. Click "About"
3. Fill email with user@example.com
4. Wait 100 ms
5. Expect title contains App
6. GET /get expecting 200
`;

  const cold = performance.now();
  // Import CLI/core already loaded — measure parse + config resolve
  const parseStart = performance.now();
  let actions = 0;
  for (let i = 0; i < 1000; i += 1) {
    actions += parseNlSteps(sample).length;
  }
  const parseMs = performance.now() - parseStart;

  const { resolveConfig } = await import('@uqe/configuration');
  const cfgStart = performance.now();
  for (let i = 0; i < 200; i += 1) {
    resolveConfig({ env: process.env });
  }
  const cfgMs = performance.now() - cfgStart;

  println('UQE bench (local, no network)');
  println('─────────────────────────────');
  println(`CLI cold path:     ${(performance.now() - cold).toFixed(1)} ms (from bench entry)`);
  println(`NL parse x1000:    ${parseMs.toFixed(1)} ms (${actions} actions total)`);
  println(`Config resolve x200: ${cfgMs.toFixed(1)} ms`);
  println('');
  println('Tip: compare before/after changes; keep NL parse under ~50ms/1000 on modest CPUs.');
  return 0;
}
