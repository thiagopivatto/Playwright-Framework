import pino, { type Logger, type LoggerOptions } from 'pino';

export type { Logger };

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|authorization|api[_-]?key|credential|cookie)/i;

function redactValue(_key: string, value: unknown): unknown {
  if (typeof value === 'string' && value.length > 0) {
    return '[REDACTED]';
  }
  return '[REDACTED]';
}

export function createLogger(
  name: string,
  options: Omit<LoggerOptions, 'name'> = {},
): Logger {
  const baseOptions: LoggerOptions = {
    name,
    level: process.env['UQE_LOG_LEVEL'] ?? 'info',
    redact: {
      paths: [
        'password',
        'secret',
        'token',
        'authorization',
        'apiKey',
        'api_key',
        'credentials',
        'headers.authorization',
        'config.credentials',
      ],
      censor: '[REDACTED]',
    },
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
    },
    hooks: {
      logMethod(inputArgs, method) {
        if (inputArgs.length >= 1 && typeof inputArgs[0] === 'object' && inputArgs[0] !== null) {
          const obj = inputArgs[0] as Record<string, unknown>;
          for (const key of Object.keys(obj)) {
            if (SENSITIVE_KEY_PATTERN.test(key)) {
              obj[key] = redactValue(key, obj[key]);
            }
          }
        }
        return method.apply(this, inputArgs);
      },
    },
  };

  return pino({ ...baseOptions, ...options, name });
}
