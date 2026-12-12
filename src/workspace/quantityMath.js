// Remove floating point arithmetic noise without rounding to a fixed unit or currency.
export function normalizeQuantity(value) {
  return Number.isFinite(value) ? Number(value.toPrecision(15)) : value;
}
export function sumSupply(entries) {
  return entries.reduce((sum,item)=>normalizeQuantity(sum + (item.kind === 'Return' ? -1 : 1) * Number(item.quantity || 0)),0);
}
export const remainingQuantity = (planned, supplied) => normalizeQuantity(Number(planned || 0) - supplied);

export function displayQuantity(value) {
  const n=Number(value);
  if (!Number.isFinite(n)) return '—';
  if (n !== 0 && Math.abs(n) < 1e-15) return String(n);
  return n.toLocaleString('en-IN',{maximumFractionDigits:15});
}
