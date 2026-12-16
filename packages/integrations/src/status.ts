import { resolveWebhookUrl } from './webhook.js';

export type IntegrationState =
  | 'VALIDATED'
  | 'IMPLEMENTED'
  | 'NOT_CONFIGURED'
  | 'NOT_STARTED';

export interface IntegrationStatusRow {
  readonly id: string;
  readonly category: string;
  readonly status: IntegrationState;
  readonly notes: string;
}

export function listIntegrationStatus(): IntegrationStatusRow[] {
  const webhook = resolveWebhookUrl();
  return [
    {
      id: 'junit',
      category: 'reporting',
      status: 'VALIDATED',
      notes: 'Exports .uqe/reports/*.junit.xml from suite reports',
    },
    {
      id: 'webhook',
      category: 'notifications',
      status: webhook ? 'IMPLEMENTED' : 'NOT_CONFIGURED',
      notes: webhook ? 'UQE_WEBHOOK_URL (or Slack/Teams URL) set' : 'Set UQE_WEBHOOK_URL to enable',
    },
    {
      id: 'slack',
      category: 'notifications',
      status: process.env.SLACK_WEBHOOK_URL ? 'IMPLEMENTED' : 'NOT_CONFIGURED',
      notes: 'Uses incoming webhook URL when configured',
    },
    {
      id: 'teams',
      category: 'notifications',
      status: process.env.TEAMS_WEBHOOK_URL ? 'IMPLEMENTED' : 'NOT_CONFIGURED',
      notes: 'Uses incoming webhook URL when configured',
    },
    {
      id: 'github-actions',
      category: 'ci',
      status: 'IMPLEMENTED',
      notes: '.github/workflows/ci.yml runs setup/build/test; JUnit artifact path documented',
    },
    {
      id: 'jira',
      category: 'alm',
      status: 'NOT_STARTED',
      notes: 'Deferred — no connection configured',
    },
  ];
}
