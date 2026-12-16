import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export interface AuditEvent {
  readonly action: string;
  readonly resource?: string;
  readonly actor?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

const AUDIT_DIR = '.uqe/audit';
const AUDIT_FILE = 'audit.jsonl';

export function auditFilePath(workingDirectory: string): string {
  return path.join(workingDirectory, AUDIT_DIR, AUDIT_FILE);
}

export async function appendAudit(
  workingDirectory: string,
  event: AuditEvent,
): Promise<void> {
  const dir = path.join(workingDirectory, AUDIT_DIR);
  await mkdir(dir, { recursive: true });
  const record = {
    at: new Date().toISOString(),
    action: event.action,
    ...(event.resource ? { resource: event.resource } : {}),
    ...(event.actor ? { actor: event.actor } : {}),
    ...(event.details ? { details: event.details } : {}),
  };
  await appendFile(auditFilePath(workingDirectory), `${JSON.stringify(record)}\n`, 'utf8');
}
