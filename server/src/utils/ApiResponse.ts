import type { Response } from 'express';

export interface ApiSuccessBody<T> {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

export class ApiResponse<T> {
  public readonly success = true as const;
  public readonly message: string;
  public readonly data: T;
  public readonly meta?: Record<string, unknown>;

  constructor(data: T, message = 'OK', meta?: Record<string, unknown>) {
    this.data = data;
    this.message = message;
    if (meta) {
      this.meta = meta;
    }
  }

  toJSON(): ApiSuccessBody<T> {
    return this.meta
      ? {
          success: true,
          message: this.message,
          data: this.data,
          meta: this.meta,
        }
      : {
          success: true,
          message: this.message,
          data: this.data,
        };
  }
}

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  data: T,
  message = 'OK',
  meta?: Record<string, unknown>,
): Response<ApiSuccessBody<T>> {
  return res.status(statusCode).json(new ApiResponse(data, message, meta).toJSON());
}
