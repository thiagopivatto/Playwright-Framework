export { appendAudit, auditFilePath, type AuditEvent } from './audit.js';
export { assertPathInside, isPathInside } from './paths.js';
export { redactSensitive, redactSensitiveString } from './redact.js';
export {
  deleteSecret,
  ensureSecretsDir,
  listSecrets,
  readSecret,
  resolveApiToken,
  secretsDir,
  writeSecret,
} from './secrets.js';
export { scanForSecrets, scanProjectSecrets, type SecretScanHit } from './scan.js';
