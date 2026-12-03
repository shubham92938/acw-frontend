import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env, integrationStatus } from './config/env.js';
import { apiLimiter, errorHandler, notFoundHandler } from './middleware/common.js';
import { csrfProtection } from './middleware/auth.js';
import apiRouter from './routes/index.js';
import mongoose from 'mongoose';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.set('query parser', 'extended');

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'same-site' },
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  }));
  app.use(cors({
    origin(origin, cb) {
      if (!origin || env.corsOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key'],
    exposedHeaders: ['Content-Disposition'],
    maxAge: 600,
  }));
  if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // WhatsApp webhook needs the raw body for signature verification
  app.use('/api/v1/webhooks', express.raw({ type: 'application/json', limit: '1mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(cookieParser());

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
        devDbShim: env.useDevDbShim && !env.mongoUri,
        integrations: integrationStatus(),
        time: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1', apiLimiter);
  // CSRF for all state-changing routes except public forms (no cookies) and provider webhooks
  app.use('/api/v1', (req, res, next) => {
    if (req.path.startsWith('/public/') || req.path.startsWith('/webhooks/')) return next();
    return csrfProtection(req, res, next);
  });
  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
