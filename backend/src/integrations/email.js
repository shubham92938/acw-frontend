import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;

export const emailConfigured = () => Boolean(env.smtp.host && env.smtp.from);

function getTransport() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transporter;
}

/**
 * Sends an email when SMTP is configured. Returns { status: 'sent' | 'not_configured' | 'failed' }.
 * Never pretends an email was sent when it was not.
 */
export async function sendEmail({ to, subject, text, html, attachments }) {
  if (!emailConfigured()) {
    if (!env.isProd && !env.isTest) {
      console.info(`[email:not-configured] To: ${to}\nSubject: ${subject}\n${text}\n`);
    }
    return { status: 'not_configured' };
  }
  try {
    const info = await getTransport().sendMail({ from: env.smtp.from, to, subject, text, html, attachments });
    return { status: 'sent', messageId: info.messageId };
  } catch (e) {
    console.error('[email] send failed', e.message);
    return { status: 'failed', error: e.message };
  }
}
