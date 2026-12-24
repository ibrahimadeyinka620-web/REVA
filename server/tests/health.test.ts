import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv, parseAllowedOrigins } from '../src/config/env.js';
import { ApiError } from '../src/utils/ApiError.js';
import { ApiResponse } from '../src/utils/ApiResponse.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp({
    allowedOrigins: ['http://localhost:3000'],
    apiPrefix: '/api/v1',
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
});

describe('REVA API foundation', () => {
  it('GET /api/v1/health returns status, service name, version, and ISO timestamp', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    const body = (await response.json()) as {
      success: boolean;
      message: string;
      data: {
        status: string;
        service: string;
        version: string;
        timestamp: string;
      };
    };

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
    expect(body.data.service).toBe('REVA API');
    expect(body.data.version).toBe('1.0.0');
    expect(Number.isNaN(Date.parse(body.data.timestamp))).toBe(false);
    expect(response.headers.get('x-request-id')).toBeTruthy();
  });

  it('sets Helmet security headers and hides x-powered-by', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);

    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-powered-by')).toBeNull();
  });

  it('allows configured CORS origin and omits header for disallowed origin', async () => {
    const allowedResponse = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'http://localhost:3000' },
    });
    expect(allowedResponse.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:3000',
    );
    expect(allowedResponse.headers.get('access-control-allow-credentials')).toBe('true');

    const disallowedResponse = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'https://untrusted.example' },
    });
    expect(disallowedResponse.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('returns structured 404 JSON for unknown API routes', async () => {
    const response = await fetch(`${baseUrl}/api/v1/unknown-endpoint`);
    const body = (await response.json()) as {
      success: boolean;
      error: { code: string; message: string; requestId?: string };
    };

    expect(response.status).toBe(404);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('ROUTE_NOT_FOUND');
    expect(body.error.message).toContain('/api/v1/unknown-endpoint');
    expect(body.error.requestId).toBeTruthy();
  });

  it('returns structured 400 JSON for malformed request body JSON', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"invalid-json": }',
    });
    const body = (await response.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('INVALID_JSON');
  });

  it('preserves safe X-Request-Id header when provided', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-Request-Id': 'req-test-123' },
    });
    expect(response.headers.get('x-request-id')).toBe('req-test-123');
  });
});

describe('Environment validation & response helpers', () => {
  it('parses allowed origins cleanly', () => {
    expect(parseAllowedOrigins('http://localhost:3000, https://app.example.com ')).toEqual([
      'http://localhost:3000',
      'https://app.example.com',
    ]);
  });

  it('loads defaults and normalizes empty Supabase placeholders to undefined', () => {
    const config = loadEnv({
      NODE_ENV: 'test',
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      DATABASE_URL: '',
    });

    expect(config.PORT).toBe(4000);
    expect(config.SERVICE_NAME).toBe('REVA API');
    expect(config.API_PREFIX).toBe('/api/v1');
    expect(config.ALLOWED_ORIGINS).toEqual([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]);
    expect(config.SUPABASE_URL).toBeUndefined();
    expect(config.DATABASE_URL).toBeUndefined();
  });

  it('rejects invalid PORT, wildcard CORS origins, and invalid API_PREFIX', () => {
    expect(() => loadEnv({ PORT: '99999' })).toThrow(/PORT/);
    expect(() => loadEnv({ ALLOWED_ORIGINS: '*' })).toThrow(/ALLOWED_ORIGINS/);
    expect(() => loadEnv({ API_PREFIX: 'api/v1' })).toThrow(/API_PREFIX/);
    expect(() => loadEnv({ SUPABASE_URL: 'ftp://invalid.example' })).toThrow(/SUPABASE_URL/);
  });

  it('constructs ApiError and ApiResponse cleanly', () => {
    const error = ApiError.badRequest('Invalid input', 'INVALID_INPUT', [
      { field: 'email', message: 'Required' },
    ]);
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('INVALID_INPUT');
    expect(error.details).toEqual([{ field: 'email', message: 'Required' }]);

    const response = new ApiResponse({ ok: true }, 'Done').toJSON();
    expect(response).toEqual({
      success: true,
      message: 'Done',
      data: { ok: true },
    });
  });
});
