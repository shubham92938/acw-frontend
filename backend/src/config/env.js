import 'dotenv/config';
import crypto from 'node:crypto';

const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

let accessSecret = process.env.JWT_ACCESS_SECRET;
if (!accessSecret) {
  if (isProd) {
    throw new Error('JWT_ACCESS_SECRET must be set in production');
  }
  // Ephemeral secret for development/test; sessions reset on restart.
  accessSecret = crypto.randomBytes(48).toString('hex');
}

export const env = {
  nodeEnv,
  isProd,
  isTest,
  port: int(process.env.PORT, 4000),
  mongoUri: process.env.MONGODB_URI || '',
  useDevDbShim: !isProd && bool(process.env.USE_DEV_DB_SHIM, false),
  jwtAccessSecret: accessSecret,
  accessTtlMinutes: int(process.env.JWT_ACCESS_TTL_MINUTES, 15),
  refreshTtlDays: int(process.env.REFRESH_TOKEN_TTL_DAYS, 7),
  cookieSecure: bool(process.env.COOKIE_SECURE, isProd),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174')
    .split(',').map((s) => s.trim()).filter(Boolean),
  erpBaseUrl: process.env.ERP_BASE_URL || 'http://localhost:5174',
  publicSiteBaseUrl: process.env.PUBLIC_SITE_BASE_URL || 'http://localhost:5173',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  storage: {
    driver: process.env.STORAGE_DRIVER || 'local',
    endpoint: process.env.S3_ENDPOINT || '',
    region: process.env.S3_REGION || 'auto',
    bucket: process.env.S3_BUCKET || '',
    accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
    maxUploadMb: int(process.env.MAX_UPLOAD_MB, 15),
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: int(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || '',
  },
  whatsapp: {
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
    appSecret: process.env.WHATSAPP_APP_SECRET || '',
    verifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '',
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
  },
};

export const integrationStatus = () => ({
  email: Boolean(env.smtp.host && env.smtp.from),
  whatsapp: Boolean(env.whatsapp.phoneNumberId && env.whatsapp.accessToken),
  whatsappWebhook: Boolean(env.whatsapp.verifyToken && env.whatsapp.appSecret),
  objectStorage: env.storage.driver === 's3' && Boolean(env.storage.bucket && env.storage.accessKeyId),
  googleOAuth: Boolean(env.googleClientId),
  storageDriver: env.storage.driver,
});
