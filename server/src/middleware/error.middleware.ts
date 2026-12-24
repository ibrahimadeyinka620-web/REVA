import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { ApiError, type ApiErrorDetail } from '../utils/ApiError.js';

interface ErrorResponseBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
    stack?: string;
  };
}

function isJsonSyntaxError(error: unknown): error is SyntaxError & { status: number } {
  return (
    error instanceof SyntaxError &&
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    (error as { status?: unknown }).status === 400 &&
    'body' in error
  );
}

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected server error occurred.';
  let details: ApiErrorDetail[] | undefined;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed.';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
    }));
  } else if (isJsonSyntaxError(err)) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON in request body.';
  } else if (err instanceof Error && env.NODE_ENV === 'development') {
    message = err.message;
  }

  if (statusCode >= 500 && env.NODE_ENV !== 'test') {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[${req.requestId ?? 'no-request-id'}] ${statusCode} ${code}: ${errorMessage}`);
  }

  const body: ErrorResponseBody = {
    success: false,
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
      ...(req.requestId ? { requestId: req.requestId } : {}),
      ...(env.NODE_ENV === 'development' && err instanceof Error && err.stack
        ? { stack: err.stack }
        : {}),
    },
  };

  res.status(statusCode).json(body);
}
