import { z } from 'zod';

/** Mirrors the backend enquiry schema so users get instant feedback; the server re-validates. */
export const phoneSchema = z.string().trim().min(1, 'Phone number is required')
  .refine((v) => /^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s()-]/g, '')), 'Enter a valid 10-digit Indian mobile number');

export const emailSchema = z.string().trim().max(200).refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email address');

export const MAX_FILE_MB = 10;
export const ACCEPTED_FILES = 'image/jpeg,image/png,image/webp,application/pdf';

export function buildFormData(values, files = []) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    fd.append(k, Array.isArray(v) ? JSON.stringify(v) : String(v));
  });
  files.forEach((f) => fd.append('attachments', f));
  return fd;
}
