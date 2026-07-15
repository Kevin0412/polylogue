/**
 * Application-wide error taxonomy. These are transport-agnostic: the HTTP layer
 * and the MCP layer both translate them into their own error shapes. The
 * `status` is an HTTP hint only — application/domain code never imports Express.
 */
export type AppErrorCode =
  | 'validation'
  | 'not_found'
  | 'conflict'
  | 'capability_mismatch'
  | 'channel_error'
  | 'schema_error'
  | 'unsupported'
  | 'internal';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: AppErrorCode, message: string, status: number, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super('validation', message, 400, details);
  }
}

export class NotFoundError extends AppError {
  constructor(entity: string, id?: string) {
    super('not_found', id ? `${entity} not found: ${id}` : `${entity} not found`, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super('conflict', message, 409, details);
  }
}

export class CapabilityMismatchError extends AppError {
  constructor(message: string, details?: unknown) {
    super('capability_mismatch', message, 422, details);
  }
}

export class SchemaError extends AppError {
  constructor(message: string, details?: unknown) {
    super('schema_error', message, 422, details);
  }
}

export class UnsupportedError extends AppError {
  constructor(message: string) {
    super('unsupported', message, 501);
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

export function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
