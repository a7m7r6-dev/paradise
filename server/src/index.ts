import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';
import { getActiveStorageDriver } from './services/storage.service.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(
    `🌿 Paradise API listening on http://localhost:${env.PORT} (env=${env.NODE_ENV}, storage=${getActiveStorageDriver()})`
  );
});

async function shutdown(signal: string) {
  console.log(`\nReceived ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
