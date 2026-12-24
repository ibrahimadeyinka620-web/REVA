import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/ApiResponse.js';

export interface HealthCheckPayload {
  status: 'ok';
  service: string;
  version: string;
  timestamp: string;
}

export function getHealthStatus(_req: Request, res: Response): Response {
  const payload: HealthCheckPayload = {
    status: 'ok',
    service: env.SERVICE_NAME,
    version: env.API_VERSION,
    timestamp: new Date().toISOString(),
  };

  return sendSuccess(res, 200, payload, `${env.SERVICE_NAME} is running`);
}
