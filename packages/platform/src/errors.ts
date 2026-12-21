export type ErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "TOO_MANY_REQUESTS"
  | "INTERNAL";

/**
 * Domain error with a stable code and an HTTP-equivalent status.
 * Controllers map this to the contract's ErrorResponse shape.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details?: Record<string, unknown> | undefined;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function badRequest(
  message = "Invalid request.",
  details?: Record<string, unknown>,
): AppError {
  return new AppError("BAD_REQUEST", message, 400, details);
}

export function unauthorized(message = "Authentication required."): AppError {
  return new AppError("UNAUTHORIZED", message, 401);
}

export function forbidden(message = "Forbidden."): AppError {
  return new AppError("FORBIDDEN", message, 403);
}

/**
 * Hidden resources use this exact error so they look identical to a missing ID
 * (ADR-03).
 */
export function notFound(message = "Resource not found."): AppError {
  return new AppError("NOT_FOUND", message, 404);
}

export function conflict(message = "Conflict."): AppError {
  return new AppError("CONFLICT", message, 409);
}

export function tooManyRequests(
  message = "Too many requests. Try again later.",
): AppError {
  return new AppError("TOO_MANY_REQUESTS", message, 429);
}
