import crypto from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Official WhatsApp Business Cloud API (Meta Graph API) adapter.
 * No unofficial automation is used. When credentials are missing every call
 * returns { status: 'not_configured' } so the UI can show the setup state
 * instead of pretending that a message was sent.
 */
export const whatsappConfigured = () => Boolean(env.whatsapp.phoneNumberId && env.whatsapp.accessToken);

const graphUrl = (p) => `https://graph.facebook.com/${env.whatsapp.apiVersion}/${p}`;

/** Normalises an Indian mobile number to E.164 digits without '+' (e.g. 919876543210). */
export function toWhatsAppNumber(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith('91')) return d;
  if (d.length === 11 && d.startsWith('0')) return `91${d.slice(1)}`;
  return d.length >= 10 ? d : null;
}

async function graphPost(pathname, body) {
  const res = await fetch(graphUrl(pathname), {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.whatsapp.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message || `WhatsApp API error ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.retryable = res.status >= 500 || res.status === 429;
    throw err;
  }
  return json;
}

async function uploadMedia(buffer, mimeType, filename) {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mimeType);
  form.append('file', new Blob([buffer], { type: mimeType }), filename);
  const res = await fetch(graphUrl(`${env.whatsapp.phoneNumberId}/media`), {
    method: 'POST', headers: { Authorization: `Bearer ${env.whatsapp.accessToken}` }, body: form, signal: AbortSignal.timeout(30000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `Media upload failed (${res.status})`);
  return json.id;
}

/**
 * Sends an approved template message, optionally with a PDF document header.
 * Retries transient failures (5xx/429) up to 2 times with backoff.
 */
export async function sendTemplate({ to, templateName, language = 'en', bodyParams = [], document }) {
  if (!whatsappConfigured()) return { status: 'not_configured' };
  const number = toWhatsAppNumber(to);
  if (!number) return { status: 'failed', error: 'Invalid recipient phone number' };
  const components = [];
  let attempt = 0;
  for (;;) {
    try {
      if (document && !components.some((c) => c.type === 'header')) {
        const mediaId = await uploadMedia(document.buffer, 'application/pdf', document.filename);
        components.push({ type: 'header', parameters: [{ type: 'document', document: { id: mediaId, filename: document.filename } }] });
      }
      if (bodyParams.length && !components.some((c) => c.type === 'body')) components.push({ type: 'body', parameters: bodyParams.map((t) => ({ type: 'text', text: String(t).slice(0, 1000) })) });
      const json = await graphPost(`${env.whatsapp.phoneNumberId}/messages`, {
        messaging_product: 'whatsapp', to: number, type: 'template', template: { name: templateName, language: { code: language }, components },
      });
      return { status: 'sent', providerMessageId: json.messages?.[0]?.id, attempts: attempt + 1 };
    } catch (e) {
      attempt += 1;
      if (!e.retryable || attempt > 2) return { status: 'failed', error: e.message, attempts: attempt };
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}

/** Verifies the X-Hub-Signature-256 header of incoming webhooks. */
export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!env.whatsapp.appSecret || !signatureHeader) return false;
  const expected = `sha256=${crypto.createHmac('sha256', env.whatsapp.appSecret).update(rawBody).digest('hex')}`;
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signatureHeader));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
