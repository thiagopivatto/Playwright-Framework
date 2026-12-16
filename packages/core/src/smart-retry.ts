import type { EngineExecutionResult } from '@uqe/contracts';

const FLAKY_PATTERNS = [
  /timeout/i,
  /net::ERR_/i,
  /ECONNRESET/i,
  /ECONNREFUSED/i,
  /ETIMEDOUT/i,
  /socket hang up/i,
  /Target closed/i,
  /Navigation failed/i,
  /page crashed/i,
  /NS_ERROR_/i,
];

const BUSINESS_ASSERT_CODES = new Set([
  'NL_ASSERTION_FAILED',
  'NAVIGATION_ASSERTION_FAILED',
  'API_ASSERTION_FAILED',
  'DB_ASSERTION_FAILED',
  'VISUAL_DIFF_FAILED',
]);

/** True when failure looks environmental / flaky rather than a hard business assert. */
export function isFlakyFailure(result: EngineExecutionResult): boolean {
  if (result.status === 'passed' || result.status === 'passed_with_healing') return false;
  const code = result.error?.code ?? '';
  if (BUSINESS_ASSERT_CODES.has(code)) {
    // Still flaky if message mentions network/timeout
    const msg = result.error?.message ?? '';
    return FLAKY_PATTERNS.some((re) => re.test(msg));
  }
  const msg = `${code} ${result.error?.message ?? ''}`;
  return FLAKY_PATTERNS.some((re) => re.test(msg));
}

export interface RetryPolicy {
  readonly maxRetries: number;
  /** Only retry flaky failures when true (default) */
  readonly flakyOnly: boolean;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxRetries: 0,
  flakyOnly: true,
};

export function shouldRetry(
  result: EngineExecutionResult,
  attempt: number,
  policy: RetryPolicy,
): boolean {
  if (attempt >= policy.maxRetries) return false;
  if (result.status === 'passed' || result.status === 'passed_with_healing') return false;
  if (!policy.flakyOnly) return true;
  return isFlakyFailure(result);
}
