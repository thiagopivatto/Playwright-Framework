const WRITE_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|REPLACE|MERGE|GRANT|REVOKE|ATTACH|DETACH|VACUUM|REINDEX|COPY)\b/i;

/**
 * Blocks mutating / DDL statements unless allowWrite is enabled.
 * Optional schema allowlist: only unqualified tables or listed schemas.
 */
export function assertSqlAllowed(
  sql: string,
  allowWrite: boolean,
  options: { allowedSchemas?: string[] } = {},
): void {
  const trimmed = sql.trim();
  if (!trimmed) {
    throw new Error('SQL query is empty');
  }
  if (!allowWrite && WRITE_PATTERN.test(trimmed)) {
    throw new Error(
      'Write/DDL SQL is blocked while allowWrite=false. Enable allowWrite in engines.database or use a SELECT.',
    );
  }

  const schemas = options.allowedSchemas?.map((s) => s.toLowerCase()).filter(Boolean);
  if (schemas && schemas.length > 0) {
    const refs = trimmed.matchAll(/\b(?:from|join|into|update|table)\s+([a-zA-Z_][\w$]*(?:\.[a-zA-Z_][\w$]*)?)/gi);
    for (const match of refs) {
      const ident = match[1]!;
      if (!ident.includes('.')) continue;
      const schema = ident.split('.')[0]!.toLowerCase();
      if (!schemas.includes(schema)) {
        throw new Error(
          `SQL references schema '${schema}' which is not in allowlist: ${schemas.join(', ')}`,
        );
      }
    }
  }
}
