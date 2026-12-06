import { format, formatDistanceToNowStrict, isValid, parseISO } from 'date-fns';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

/** Server money is integer paise. */
export const money = (paise, { compact = false, whole = false } = {}) => {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) return '—';
  const r = Number(paise) / 100;
  if (compact && Math.abs(r) >= 100000) {
    const v = Math.abs(r) >= 1e7 ? `${(r / 1e7).toFixed(2)} Cr` : `${(r / 1e5).toFixed(2)} L`;
    return `₹${v.replace('.00', '')}`;
  }
  return (whole ? inr0 : inr).format(r);
};
/** Paise → rupee string for form inputs. */
export const toRupeeInput = (paise) => (paise === null || paise === undefined ? '' : (Number(paise) / 100).toFixed(2).replace(/\.00$/, ''));
export const qty = (milli) => (milli === null || milli === undefined ? '—' : num.format(Number(milli) / 1000));
export const pct = (bp) => (bp === null || bp === undefined ? '—' : `${num.format(Number(bp) / 100)}%`);

const toDate = (d) => (d instanceof Date ? d : typeof d === 'string' ? parseISO(d) : new Date(d));
export const date = (d, f = 'dd MMM yyyy') => { if (!d) return '—'; const x = toDate(d); return isValid(x) ? format(x, f) : '—'; };
export const dateTime = (d) => date(d, 'dd MMM yyyy, h:mm a');
export const ago = (d) => { if (!d) return '—'; const x = toDate(d); return isValid(x) ? `${formatDistanceToNowStrict(x)} ago` : '—'; };
export const isoDay = (d = new Date()) => format(toDate(d), 'yyyy-MM-dd');
export const number = (n) => (n === null || n === undefined ? '—' : num.format(n));
