import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);

let shimInstance = null;

/**
 * Connects to MongoDB. In development, when USE_DEV_DB_SHIM=true and no URI is
 * reachable, the bundled dev-only wire-protocol shim is started instead.
 */
export async function connectDatabase(uri = env.mongoUri) {
  let target = uri;
  if (env.useDevDbShim && !target) {
    const { createShim } = await import('../dev/mongo-shim/server.js');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const here = path.dirname(fileURLToPath(import.meta.url));
    shimInstance = createShim({
      port: Number(process.env.SHIM_PORT || 27018),
      persistFile: path.resolve(here, '../../.dev-data/acw-dev-db.json'),
    });
    await shimInstance.start();
    target = shimInstance.uri('acw');
    console.warn('[db] Using DEV-ONLY MongoDB shim. Configure MONGODB_URI for real MongoDB.');
  }
  if (!target) throw new Error('MONGODB_URI is not configured');
  await mongoose.connect(target, { serverSelectionTimeoutMS: 10000 });
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  if (shimInstance) await shimInstance.stop();
}

/**
 * Runs `fn` inside a MongoDB transaction. Production deployments must use a
 * replica set / Atlas cluster so the transaction is real and atomic.
 */
export async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
