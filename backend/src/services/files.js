import crypto from 'node:crypto';
import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { FileMetadata } from '../models/index.js';
import { makeStorageKey, putObject, storageDriver } from '../integrations/storage.js';
import { AppError } from '../utils/AppError.js';
import { ALLOWED_MIME } from '../middleware/common.js';

const KIND_SETS = {
  image: [...ALLOWED_MIME.image],
  document: [...ALLOWED_MIME.image, ...ALLOWED_MIME.document],
  design: [...ALLOWED_MIME.image, ...ALLOWED_MIME.document, ...ALLOWED_MIME.cad],
  any: [...ALLOWED_MIME.image, ...ALLOWED_MIME.document, ...ALLOWED_MIME.cad, ...ALLOWED_MIME.office],
};

const sanitizeName = (n) => path.basename(String(n || 'file')).replace(/[^\w.\- ()]/g, '_').slice(0, 200) || 'file';

/**
 * Detects the real file type from magic bytes (never trusting the client
 * mimetype or extension), validates against the allowed set, and stores it.
 */
export async function detectAndValidate(file, kind = 'document') {
  const allowed = KIND_SETS[kind] || KIND_SETS.document;
  const ext = path.extname(file.originalname || '').toLowerCase();
  let detected = await fileTypeFromBuffer(file.buffer);
  let mime = detected?.mime;
  // DWG/DXF are not always detectable by magic bytes: accept only by explicit extension + design kind
  if (!mime && (kind === 'design' || kind === 'any')) {
    if (ext === '.dxf' && file.buffer.slice(0, 64).toString('latin1').includes('SECTION')) mime = 'image/vnd.dxf';
    if (ext === '.dwg' && file.buffer.slice(0, 4).toString('latin1').startsWith('AC10')) mime = 'image/vnd.dwg';
  }
  if (mime === 'application/x-cfb' || mime === 'application/zip') {
    if (kind !== 'any') mime = undefined;
    else if (ext === '.xlsx') mime = ALLOWED_MIME.office[0];
    else if (ext === '.docx') mime = ALLOWED_MIME.office[1];
  }
  if (!mime || !allowed.includes(mime)) {
    throw new AppError(415, `Unsupported file type for "${sanitizeName(file.originalname)}". Allowed: ${kind === 'image' ? 'JPG, PNG, WEBP' : kind === 'design' ? 'PDF, images, DWG, DXF' : 'PDF and images'}`, undefined, 'UNSUPPORTED_FILE');
  }
  detected = detected || { ext: ext.replace('.', '') };
  return { mime, ext: detected.ext || ext.replace('.', '') };
}

export async function storeUpload(file, meta = {}, { kind = 'document', session } = {}) {
  const { mime, ext } = await detectAndValidate(file, kind);
  const key = makeStorageKey(ext);
  const driver = await putObject(key, file.buffer, mime);
  const [doc] = await FileMetadata.create([{
    originalName: sanitizeName(file.originalname),
    storageKey: key,
    driver,
    mimeType: mime,
    size: file.size ?? file.buffer.length,
    checksum: crypto.createHash('sha256').update(file.buffer).digest('hex'),
    visibility: meta.visibility || 'private',
    ...meta,
  }], { session });
  return doc;
}

export async function storeUploads(files = [], meta = {}, opts = {}) {
  const out = [];
  for (const f of files) out.push(await storeUpload(f, meta, opts));
  return out;
}

export { storageDriver };
