/**
 * The one error type the API exposes to clients. Anything else that escapes a handler is treated as a bug and
 * returned as a generic 500, so internal messages never leak.
 */
export class AppError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, message: string, status = 400) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = status
  }
}

/** Always throws. For callbacks that must not return. */
export function fail(code: string, message: string, status = 400): never {
  throw new AppError(code, message, status)
}

/** Throws an AppError unless `condition` holds. Narrows the condition for the type checker. */
export function ensure(condition: unknown, code: string, message: string, status = 400): asserts condition {
  if (!condition) throw new AppError(code, message, status)
}

export const HttpStatus = {
  BadRequest: 400,
  Forbidden: 403,
  NotFound: 404,
  MethodNotAllowed: 405,
  Conflict: 409,
  PayloadTooLarge: 413,
  Unprocessable: 422,
  TooManyRequests: 429,
  BadGateway: 502,
  Unavailable: 503,
} as const
