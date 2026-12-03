/**
 * Destructive restore of an ACW ERP backup (EJSON file produced by
 * POST /api/v1/backups). CLI-only by design — never exposed over HTTP.
 *
 *   npm run restore -- ./acw-backup-2026-12-03.json            # dry run
 *   npm run restore -- ./acw-backup-2026-12-03.json --confirm  # replace data
 *
 * Password hashes are never included in backups. Existing users keep their
 * current password hash if their _id matches; other users must use
 * "Forgot password" after the restore.
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { EJSON } from 'bson';
import * as Models from '../models/index.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { BACKUP_COLLECTIONS } from '../controllers/insights.controller.js';

const [file, ...flags] = process.argv.slice(2);
const confirm = flags.includes('--confirm');

if (!file) {
  console.error('Usage: npm run restore -- <backup-file.json> [--confirm]');
  process.exit(1);
}

const parsed = EJSON.parse(await readFile(file, 'utf8'), { relaxed: false });
if (parsed?.app !== 'acw-erp' || !parsed.data) {
  console.error('Not a valid ACW backup file.');
  process.exit(1);
}

await connectDatabase();
console.log(`Backup created ${new Date(parsed.createdAt).toISOString()}`);
const plan = [];
for (const name of BACKUP_COLLECTIONS) {
  if (!parsed.data[name] || !Models[name]) continue;
  plan.push({ name, incoming: parsed.data[name].length, current: await Models[name].estimatedDocumentCount() });
}
console.table(plan);

if (!confirm) {
  console.log('\nDry run only. Re-run with --confirm to REPLACE the collections above.');
  await disconnectDatabase();
  process.exit(0);
}

const keepHashes = new Map((await Models.User.find().select('+passwordHash').lean()).map((u) => [String(u._id), u.passwordHash]));
for (const { name } of plan) {
  const coll = Models[name].collection;
  let docs = parsed.data[name];
  if (name === 'User') docs = docs.map((u) => ({ ...u, passwordHash: keepHashes.get(String(u._id)) || undefined }));
  await coll.deleteMany({});
  if (docs.length) await coll.insertMany(docs, { ordered: false });
  console.log(`restored ${name}: ${docs.length}`);
}
// Invalidate all sessions so everyone signs in against restored data.
await Models.Session.deleteMany({});
console.log('\nRestore complete. All sessions were signed out.');
await disconnectDatabase();
