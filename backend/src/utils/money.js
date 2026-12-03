/**
 * Financial arithmetic for ACW.
 *
 * STRATEGY: every monetary value is stored and computed as an INTEGER number of
 * paise (1 INR = 100 paise). Quantities are handled as integer thousandths
 * ("milli-units") during computation. Multiplications use BigInt so they never
 * lose precision, and rounding is half-up (away from zero) at the line level.
 * JavaScript floating point is never used as the authoritative representation.
 */
import { AppError } from './AppError.js';

const MONEY_RE = /^-?\d{1,13}(\.\d{1,2})?$/;
const QTY_RE = /^-?\d{1,12}(\.\d{1,3})?$/;
const PERCENT_RE = /^\d{1,3}(\.\d{1,2})?$/;

function normaliseNumeric(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    // Represent the number exactly as the user typed it (no exponent)
    return input.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 6 });
  }
  if (typeof input === 'string') return input.trim().replace(/,/g, '');
  return null;
}

/** Converts a rupee amount ("1234.50", 1234.5) to integer paise. */
export function toPaise(input, { field = 'amount', allowNegative = false } = {}) {
  if (input === null || input === undefined || input === '') throw new AppError(422, `${field} is required`);
  const s = normaliseNumeric(input);
  if (s === null || !MONEY_RE.test(s)) throw new AppError(422, `${field} must be a valid amount with up to 2 decimals`);
  const negative = s.startsWith('-');
  const [rupees, frac = ''] = s.replace('-', '').split('.');
  const paise = Number(rupees) * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(paise)) throw new AppError(422, `${field} is too large`);
  if (negative && !allowNegative) throw new AppError(422, `${field} cannot be negative`);
  return negative ? -paise : paise;
}

/** Converts a quantity ("2.4", 180) to integer thousandths. */
export function toMilli(input, { field = 'quantity', allowNegative = false, allowZero = false } = {}) {
  const s = normaliseNumeric(input);
  if (s === null || !QTY_RE.test(s)) throw new AppError(422, `${field} must be a number with up to 3 decimals`);
  const negative = s.startsWith('-');
  const [whole, frac = ''] = s.replace('-', '').split('.');
  const milli = Number(whole) * 1000 + Number((frac + '000').slice(0, 3));
  if (!Number.isSafeInteger(milli)) throw new AppError(422, `${field} is too large`);
  if (negative && !allowNegative) throw new AppError(422, `${field} cannot be negative`);
  if (milli === 0 && !allowZero) throw new AppError(422, `${field} must be greater than zero`);
  return negative ? -milli : milli;
}

/** Percentage ("18", "2.5") → basis points (1800, 250). */
export function toBasisPoints(input, { field = 'percentage', max = 10000 } = {}) {
  if (input === null || input === undefined || input === '') return 0;
  const s = normaliseNumeric(input);
  if (s === null || !PERCENT_RE.test(s)) throw new AppError(422, `${field} must be a percentage with up to 2 decimals`);
  const [w, f = ''] = s.split('.');
  const bp = Number(w) * 100 + Number((f + '00').slice(0, 2));
  if (bp > max) throw new AppError(422, `${field} cannot exceed ${max / 100}%`);
  return bp;
}

/** Integer division with half-up rounding (away from zero) using BigInt. */
function divRound(numerator, denominator) {
  const n = BigInt(numerator);
  const d = BigInt(denominator);
  const neg = (n < 0n) !== (d < 0n);
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  let q = an / ad;
  if ((an % ad) * 2n >= ad) q += 1n;
  const out = neg ? -q : q;
  const num = Number(out);
  if (!Number.isSafeInteger(num)) throw new AppError(422, 'Amount exceeds supported range');
  return num;
}

/** qty (milli) × rate (paise) → paise. */
export const multiplyQtyRate = (qtyMilli, ratePaise) => divRound(BigInt(qtyMilli) * BigInt(ratePaise), 1000n);
/** amount (paise) × basis points → paise. */
export const applyBasisPoints = (amountPaise, bp) => divRound(BigInt(amountPaise) * BigInt(bp), 10000n);

export const milliToNumber = (milli) => milli / 1000;
export const paiseToRupeeString = (paise) => {
  const neg = paise < 0;
  const a = Math.abs(paise);
  return `${neg ? '-' : ''}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
};

/** Formats paise as an Indian-grouped INR string, e.g. ₹4,20,000.00 */
export function formatINR(paise, { symbol = true, decimals = true } = {}) {
  const neg = paise < 0;
  const a = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(a / 100);
  const p = String(a % 100).padStart(2, '0');
  const s = String(rupees);
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
  return `${neg ? '-' : ''}${symbol ? '₹' : ''}${grouped}${decimals ? `.${p}` : ''}`;
}

/**
 * Computes financial document lines and totals on the server.
 * Input items: { description, quantity, unit, rate, discountPercent, taxPercent, ...extra }
 * where rate is rupees (string/number) unless `ratePaise` is supplied directly.
 */
export function computeDocument(items, { defaultTaxPercent } = {}) {
  if (!Array.isArray(items) || items.length === 0) throw new AppError(422, 'At least one line item is required');
  const lines = items.map((raw, i) => {
    const label = `Line ${i + 1}`;
    const qtyMilli = raw.qtyMilli ?? toMilli(raw.quantity, { field: `${label} quantity`, allowNegative: Boolean(raw.allowNegativeQty) });
    const rate = raw.ratePaise ?? toPaise(raw.rate, { field: `${label} rate` });
    const discountBp = raw.discountBp ?? toBasisPoints(raw.discountPercent, { field: `${label} discount` });
    const taxBp = raw.taxBp ?? toBasisPoints(raw.taxPercent ?? defaultTaxPercent ?? 0, { field: `${label} tax`, max: 5000 });
    const gross = multiplyQtyRate(qtyMilli, rate);
    const discount = applyBasisPoints(gross, discountBp);
    const taxable = gross - discount;
    const tax = applyBasisPoints(taxable, taxBp);
    const { quantity, rate: _r, discountPercent, taxPercent, allowNegativeQty, ...extra } = raw;
    return {
      ...extra,
      description: String(raw.description || '').trim(),
      unit: raw.unit ? String(raw.unit).trim() : '',
      qtyMilli,
      rate,
      discountBp,
      taxBp,
      gross,
      discount,
      taxable,
      tax,
      total: taxable + tax,
    };
  });
  for (const [i, l] of lines.entries()) {
    if (!l.description) throw new AppError(422, `Line ${i + 1} description is required`);
  }
  const sum = (k) => lines.reduce((s, l) => s + l[k], 0);
  const totals = {
    subtotal: sum('gross'),
    discountTotal: sum('discount'),
    taxableTotal: sum('taxable'),
    taxTotal: sum('tax'),
    grandTotal: sum('total'),
  };
  return { lines, totals };
}
