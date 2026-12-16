export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'CONFIG_ERROR'
  | 'PLUGIN_ERROR'
  | 'ENGINE_ERROR'
  | 'CAPABILITY_NOT_SUPPORTED'
  | 'AUTHORIZATION_ERROR'
  | 'TENANT_ISOLATION_ERROR'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR'
  | 'TIMEOUT'
  | 'CANCELLED';

export interface UqeErrorOptions {
  readonly code: ErrorCode;
  readonly message: string;
  readonly cause?: unknown;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly retryable?: boolean;
}

export class UqeError extends Error {
  readonly code: ErrorCode;
  readonly details: Readonly<Record<string, unknown>>;
  readonly retryable: boolean;

  constructor(options: UqeErrorOptions) {
    super(options.message);
    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
    this.name = 'UqeError';
    this.code = options.code;
    this.details = options.details ?? {};
    this.retryable = options.retryable ?? false;
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      details: this.details,
      retryable: this.retryable,
    };
  }
}

export function validationError(
  message: string,
  details?: Readonly<Record<string, unknown>>,
): UqeError {
  return new UqeError(
    details === undefined
      ? { code: 'VALIDATION_ERROR', message }
      : { code: 'VALIDATION_ERROR', message, details },
  );
}

export function configError(
  message: string,
  details?: Readonly<Record<string, unknown>>,
): UqeError {
  return new UqeError(
    details === undefined
      ? { code: 'CONFIG_ERROR', message }
      : { code: 'CONFIG_ERROR', message, details },
  );
}

export function capabilityNotSupported(capability: string, engineId: string): UqeError {
  return new UqeError({
    code: 'CAPABILITY_NOT_SUPPORTED',
    message: `Engine '${engineId}' does not support capability '${capability}'`,
    details: { capability, engineId },
  });
}
