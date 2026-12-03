import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_ROOT = path.resolve(__dirname, '../../uploads/private');

let s3Client = null;
async function getS3() {
  if (s3Client) return s3Client;
  const { S3Client } = await import('@aws-sdk/client-s3');
  s3Client = new S3Client({
    region: env.storage.region,
    endpoint: env.storage.endpoint || undefined,
    credentials: { accessKeyId: env.storage.accessKeyId, secretAccessKey: env.storage.secretAccessKey },
    forcePathStyle: Boolean(env.storage.endpoint),
  });
  return s3Client;
}

export const storageDriver = () => (env.storage.driver === 's3' ? 's3' : 'local');

/** Random, non-guessable storage key. Never derived from user input. */
export function makeStorageKey(ext = '') {
  const d = new Date();
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase();
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomBytes(24).toString('hex')}${safeExt ? `.${safeExt}` : ''}`;
}

export async function putObject(key, buffer, mimeType) {
  if (storageDriver() === 's3') {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await getS3();
    await client.send(new PutObjectCommand({ Bucket: env.storage.bucket, Key: key, Body: buffer, ContentType: mimeType }));
    return 's3';
  }
  const full = path.join(LOCAL_ROOT, key);
  if (!full.startsWith(LOCAL_ROOT)) throw new Error('Invalid storage key');
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buffer, { mode: 0o600 });
  return 'local';
}

export async function getObjectStream(file) {
  if (file.driver === 's3') {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await getS3();
    const out = await client.send(new GetObjectCommand({ Bucket: env.storage.bucket, Key: file.storageKey }));
    return out.Body;
  }
  const full = path.join(LOCAL_ROOT, file.storageKey);
  if (!full.startsWith(LOCAL_ROOT)) throw new Error('Invalid storage key');
  return createReadStream(full);
}

export async function getObjectBuffer(file) {
  const stream = await getObjectStream(file);
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks);
}

export async function deleteObject(file) {
  if (file.driver === 's3') {
    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await getS3();
    await client.send(new DeleteObjectCommand({ Bucket: env.storage.bucket, Key: file.storageKey }));
    return;
  }
  const full = path.join(LOCAL_ROOT, file.storageKey);
  if (full.startsWith(LOCAL_ROOT)) await fs.rm(full, { force: true });
}
