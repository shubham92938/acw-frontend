import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { ensureBaseData } from './services/bootstrap.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';

async function main() {
  await connectDatabase();
  await ensureBaseData();
  const app = createApp();
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`[acw] API listening on http://0.0.0.0:${env.port}/api/v1 (${env.nodeEnv})`);
  });
  startScheduler();

  const shutdown = async (signal) => {
    console.log(`[acw] ${signal} received, shutting down`);
    stopScheduler();
    server.close();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((e) => {
  console.error('[acw] failed to start', e);
  process.exit(1);
});
