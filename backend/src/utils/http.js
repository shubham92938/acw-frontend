import mongoose from 'mongoose';
import { AppError } from './AppError.js';

/** Consistent success envelope: { success: true, data, meta? } */
export const ok = (res, data, meta, status = 200) => res.status(status).json({ success: true, data, ...(meta ? { meta } : {}) });
export const created = (res, data) => ok(res, data, undefined, 201);

export function parsePagination(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function parseSort(sortParam, allowed, fallback = '-createdAt') {
  const raw = String(sortParam || fallback);
  const field = raw.replace(/^-/, '');
  if (!allowed.includes(field)) return parseSort(fallback, [fallback.replace(/^-/, '')]);
  return { [field]: raw.startsWith('-') ? -1 : 1 };
}

export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function searchFilter(q, fields) {
  if (!q || !String(q).trim()) return {};
  const rx = new RegExp(escapeRegex(String(q).trim().slice(0, 100)), 'i');
  return { $or: fields.map((f) => ({ [f]: rx })) };
}

export function assertObjectId(id, what = 'id') {
  if (!mongoose.isValidObjectId(id)) throw new AppError(400, `Invalid ${what}`, undefined, 'INVALID_ID');
  return new mongoose.Types.ObjectId(String(id));
}

export function dateRangeFilter(field, from, to) {
  const f = {};
  if (from) { const d = new Date(from); if (!Number.isNaN(d.getTime())) f.$gte = d; }
  if (to) { const d = new Date(to); if (!Number.isNaN(d.getTime())) { d.setHours(23, 59, 59, 999); f.$lte = d; } }
  return Object.keys(f).length ? { [field]: f } : {};
}

export async function paginate(Model, filter, { page, limit, skip }, { sort = { createdAt: -1 }, populate, select, lean = true } = {}) {
  let q = Model.find(filter).sort(sort).skip(skip).limit(limit);
  if (select) q = q.select(select);
  if (populate) for (const p of [].concat(populate)) q = q.populate(p);
  if (lean) q = q.lean({ virtuals: true });
  const [items, total] = await Promise.all([q, Model.countDocuments(filter)]);
  return { items, meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export function toCsv(rows, columns) {
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
    // Mitigate CSV/formula injection
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const header = columns.map((c) => esc(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => esc(typeof c.value === 'function' ? c.value(r) : r[c.value])).join(',')).join('\n');
  return `\uFEFF${header}\n${body}\n`;
}

export function sendCsv(res, filename, rows, columns) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"`);
  res.send(toCsv(rows, columns));
}

export const startOfDayUTC = (d) => {
  const x = new Date(d);
  return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()));
};
