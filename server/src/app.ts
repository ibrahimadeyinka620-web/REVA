import cors, { type CorsOptions } from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import crypto from 'node:crypto';
import { env } from './config/env.js';
import { errorMiddleware } from './middleware/error.middleware.js';
import { notFoundMiddleware } from './middleware/notFound.middleware.js';
import { createApiRouter } from './routes/index.js';
import type { AuthService } from './services/auth.service.js';

export interface CreateAppOptions {
  allowedOrigins?: string[];
  apiPrefix?: string;
  authService?: AuthService;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const allowedOrigins = options.allowedOrigins ?? env.ALLOWED_ORIGINS;
  const apiPrefix = options.apiPrefix ?? env.API_PREFIX;

  app.disable('x-powered-by');
  app.use(helmet());

  const corsOptions: CorsOptions = {
    origin(requestOrigin, callback) {
      // Allow non-browser requests without an Origin header (e.g., health checks, curl, server-to-server).
      if (!requestOrigin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.includes(requestOrigin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  };

  app.use(cors(corsOptions));

  app.use((req, res, next) => {
    const incomingId = req.header('X-Request-Id');
    const requestId =
      incomingId && /^[a-zA-Z0-9._-]{1,64}$/.test(incomingId)
        ? incomingId
        : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  });

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  app.use(apiPrefix, createApiRouter(options.authService));

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

const app = createApp();

export default app;
