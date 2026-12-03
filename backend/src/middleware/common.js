import multer from 'multer';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

/** Validates req[part] with a zod schema and replaces it with the parsed value. */
export const validate = (schema, part = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[part] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return next(new AppError(422, details[0]?.message ? `${details[0].path ? `${details[0].path}: ` : ''}${details[0].message}` : 'Validation failed', details, 'VALIDATION_ERROR'));
  }
  if (part === 'query') req.validatedQuery = result.data;
  else req[part] = result.data;
  return next();
};

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, undefined, 'ROUTE_NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;
  let code = err.code;

  if (err instanceof ZodError) {
    status = 422; code = 'VALIDATION_ERROR';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    message = details[0]?.message || 'Validation failed';
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 422; code = 'VALIDATION_ERROR';
    details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    message = details[0]?.message || 'Validation failed';
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400; code = 'INVALID_ID'; message = `Invalid value for ${err.path}`;
  } else if (err?.code === 11000) {
    status = 409; code = 'DUPLICATE';
    const field = Object.keys(err.keyValue || err.keyPattern || {})[0];
    message = field ? `A record with this ${field} already exists` : 'Duplicate record';
  } else if (err instanceof multer.MulterError) {
    status = 413; code = 'UPLOAD_ERROR';
    message = err.code === 'LIMIT_FILE_SIZE' ? `File too large (max ${env.storage.maxUploadMb} MB)` : err.message;
  } else if (err.type === 'entity.too.large') {
    status = 413; code = 'PAYLOAD_TOO_LARGE'; message = 'Request body too large';
  } else if (typeof err.code === 'number') {
    code = undefined; // never leak raw driver codes
  }

  if (status >= 500) {
    console.error('[error]', req.method, req.originalUrl, err);
    if (env.isProd) message = 'Internal server error';
  }
  res.status(status).json({ success: false, error: { message, code: code || (status >= 500 ? 'INTERNAL' : 'ERROR'), ...(details ? { details } : {}) } });
}

// ---------------- Rate limits ----------------
const limiterBase = { standardHeaders: 'draft-7', legacyHeaders: false, handler: (_req, _res, next, opts) => next(new AppError(429, opts.message || 'Too many requests, please try again later', undefined, 'RATE_LIMITED')) };
const skipInTest = () => env.isTest && !process.env.TEST_RATE_LIMITS;

export const apiLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: 600, skip: skipInTest });
export const authLimiter = rateLimit({ ...limiterBase, windowMs: 15 * 60_000, limit: 30, message: 'Too many authentication attempts. Try again in a few minutes.', skip: skipInTest });
export const publicFormLimiter = rateLimit({ ...limiterBase, windowMs: 60 * 60_000, limit: 10, message: 'Too many submissions from this network. Please call us instead or try later.', skip: skipInTest });

// ---------------- Uploads ----------------
export const ALLOWED_MIME = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'],
  document: ['application/pdf'],
  cad: ['image/vnd.dwg', 'application/acad', 'application/x-dwg', 'image/vnd.dxf', 'application/dxf'],
  office: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
};

export const uploadMiddleware = ({ maxFiles = 10, maxMb = env.storage.maxUploadMb } = {}) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxMb * 1024 * 1024, files: maxFiles, fields: 40 },
});
