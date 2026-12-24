import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/ApiError.js';

export function notFoundMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const safePath = req.originalUrl.slice(0, 120);
  next(ApiError.notFound(`Route not found: ${req.method} ${safePath}`, 'ROUTE_NOT_FOUND'));
}
