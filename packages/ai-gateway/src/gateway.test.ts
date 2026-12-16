import { describe, expect, it } from 'vitest';
import { createAiGateway } from './gateway.js';

describe('AiGateway', () => {
  it('defaults to noop when disabled', async () => {
    const gateway = createAiGateway({ enabled: false });
    const status = gateway.status();
    expect(status.provider).toBe('noop');
    expect(status.live).toBe(false);

    const result = await gateway.explainFailure({
      testName: 'web-smoke',
      status: 'failed',
      error: 'timeout',
    });
    expect(result.offline).toBe(true);
    expect(result.text).toMatch(/noop/i);
  });
});
