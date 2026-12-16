import type { EngineExecutionResult } from '@uqe/contracts';

export type FailureClass = 'application' | 'automation' | 'environment' | 'unknown' | 'none';

export interface FailureClassification {
  readonly class: FailureClass;
  readonly confidence: number;
  readonly reason: string;
}

export function classifyFailure(result: EngineExecutionResult): FailureClassification {
  if (result.status === 'passed' || result.status === 'passed_with_healing') {
    return { class: 'none', confidence: 1, reason: 'Execution passed' };
  }

  const code = result.error?.code ?? '';
  const message = result.error?.message ?? '';
  const category = result.error?.category;

  if (category === 'application_defect' || /ASSERTION|EXPECT|DIFF/i.test(code)) {
    return {
      class: 'application',
      confidence: 0.85,
      reason: `Assertion/business failure (${code || 'assert'})`,
    };
  }

  if (
    /ECONNREFUSED|ENOTFOUND|ECONNRESET|ETIMEDOUT|net::ERR_|DNS|certificate/i.test(message) ||
    /ENV|NETWORK/i.test(code)
  ) {
    return {
      class: 'environment',
      confidence: 0.8,
      reason: 'Network/environment signal in error',
    };
  }

  if (
    category === 'automation_defect' ||
    /SELECTOR|LOCATOR|SESSION|PLAYWRIGHT|NL_STEPS|TIMEOUT/i.test(code) ||
    /strict mode violation|waiting for locator|not found/i.test(message)
  ) {
    return {
      class: 'automation',
      confidence: 0.75,
      reason: 'Selector/session/automation defect signal',
    };
  }

  return {
    class: 'unknown',
    confidence: 0.4,
    reason: message || code || 'No error details',
  };
}
