import { createAiGateway } from '@uqe/ai-gateway';
import { loadProjectConfig, projectConfigExists } from '@uqe/configuration';
import { readExecutionHistory } from '@uqe/core';
import { printErr, println } from '../io.js';

export async function cmdAi(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'status';

  let enabled = false;
  if (await projectConfigExists()) {
    const loaded = await loadProjectConfig();
    if (loaded.ok) enabled = Boolean(loaded.value.config.ai.enabled);
  }
  if (process.env.UQE_AI_ENABLED === '1' || process.env.UQE_AI_ENABLED === 'true') {
    enabled = true;
  }

  const gateway = createAiGateway({ enabled });

  if (sub === 'status') {
    const status = gateway.status();
    println('AI gateway');
    println('──────────');
    println(`Enabled:  ${status.enabled ? 'yes' : 'no'}`);
    println(`Provider: ${status.provider}`);
    println(`Live:     ${status.live ? 'yes' : 'no (noop)'}`);
    if (!status.live) {
      println('');
      println('To enable live AI:');
      println('  1) uqe config set — enable ai in .uqe/config.yaml (ai.enabled: true)');
      println('  2) set UQE_AI_BASE_URL and UQE_AI_API_KEY');
    }
    return 0;
  }

  if (sub === 'explain') {
    const executionId = argv[1];
    const history = await readExecutionHistory(process.cwd(), 50);
    const record = executionId
      ? history.find((item) => item.executionId === executionId)
      : history.find((item) => item.status !== 'passed' && item.status !== 'passed_with_healing') ||
        history[0];

    if (!record) {
      printErr('No execution found to explain. Run a test first.');
      return 1;
    }

    const result = await gateway.explainFailure({
      testName: record.testName,
      status: record.status,
      engineId: record.engineId,
      ...(record.error ? { error: record.error } : {}),
    });

    println(`Execution: ${record.executionId}`);
    println(`Provider:  ${result.provider}${result.offline ? ' (offline)' : ''}`);
    println('');
    println(result.text);
    return 0;
  }

  printErr(`Unknown ai subcommand: ${sub}`);
  printErr('Use: uqe ai status | uqe ai explain [executionId]');
  return 2;
}
