import { redactSensitive } from '@uqe/security';
import type { SuiteReport } from '@uqe/core';

export interface WebhookNotifyResult {
  readonly configured: boolean;
  readonly ok: boolean;
  readonly statusCode?: number;
  readonly message: string;
}

export function resolveWebhookUrl(explicit?: string): string | undefined {
  return (
    explicit?.trim() ||
    process.env.UQE_WEBHOOK_URL?.trim() ||
    process.env.SLACK_WEBHOOK_URL?.trim() ||
    process.env.TEAMS_WEBHOOK_URL?.trim() ||
    undefined
  );
}

export async function notifyWebhook(
  report: SuiteReport,
  webhookUrl?: string,
): Promise<WebhookNotifyResult> {
  const url = resolveWebhookUrl(webhookUrl);
  if (!url) {
    return {
      configured: false,
      ok: false,
      message: 'No webhook URL configured (UQE_WEBHOOK_URL / Slack / Teams)',
    };
  }

  const payload = redactSensitive({
    text: `Universal QE suite ${report.id}: ${report.summary.passed}/${report.summary.total} passed`,
    report: {
      id: report.id,
      generatedAt: report.generatedAt,
      summary: report.summary,
    },
  });

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return {
      configured: true,
      ok: response.ok,
      statusCode: response.status,
      message: response.ok ? 'Webhook delivered' : `Webhook HTTP ${response.status}`,
    };
  } catch (cause) {
    return {
      configured: true,
      ok: false,
      message: cause instanceof Error ? cause.message : String(cause),
    };
  }
}
