const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|api[_-]?key|cookie|credential|private[_-]?key/i;

const SENSITIVE_VALUE =
  /(Bearer\s+[A-Za-z0-9\-._~+/]+=*)|(postgres(ql)?:\/\/[^\s]+)|(sk-[A-Za-z0-9]{16,})/gi;

export function redactSensitiveString(input: string): string {
  return input.replace(SENSITIVE_VALUE, '[REDACTED]');
}

export function redactSensitive<T>(value: T): T {
  if (typeof value === 'string') {
    return redactSensitiveString(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item)) as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitive(nested);
      }
    }
    return out as T;
  }
  return value;
}
