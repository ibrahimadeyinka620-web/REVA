import app from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.PORT, () => {
  console.info(
    `${env.SERVICE_NAME} v${env.API_VERSION} listening on port ${env.PORT} (${env.NODE_ENV}) at ${env.API_PREFIX}`,
  );
});

function shutdown(signal: string): void {
  console.info(`Received ${signal}. Closing ${env.SERVICE_NAME} gracefully...`);
  server.close((err) => {
    if (err) {
      console.error('Error while closing HTTP server:', err.message);
      process.exit(1);
    }
    process.exit(0);
  });

  // Force exit if active connections do not drain within 10 seconds.
  setTimeout(() => {
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
