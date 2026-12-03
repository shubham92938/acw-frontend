import { Invoice } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

/** Derives invoice status from amounts and due date. Draft/cancelled are left untouched. */
export function deriveInvoiceStatus(inv, now = new Date()) {
  if (['draft', 'cancelled'].includes(inv.status)) return inv.status;
  const outstanding = inv.totals.grandTotal - (inv.amountPaid || 0) - (inv.creditedAmount || 0);
  if (outstanding <= 0) return 'paid';
  if (new Date(inv.dueDate) < startOfToday(now)) return 'overdue';
  if ((inv.amountPaid || 0) > 0 || (inv.creditedAmount || 0) > 0) return 'partially_paid';
  return 'issued';
}

function startOfToday(now) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function recomputeInvoice(inv) {
  inv.outstanding = Math.max(0, inv.totals.grandTotal - (inv.amountPaid || 0) - (inv.creditedAmount || 0));
  inv.status = deriveInvoiceStatus(inv);
  return inv;
}

/** Applies a payment allocation to an invoice inside a transaction, enforcing outstanding limits. */
export async function applyAllocation(invoiceId, amount, { customerId, session, by }) {
  const inv = await Invoice.findById(invoiceId).session(session);
  if (!inv) throw new AppError(404, 'Invoice not found');
  if (String(inv.customer) !== String(customerId)) throw new AppError(400, `Invoice ${inv.number || inv.draftRef} belongs to another customer`);
  if (!['issued', 'partially_paid', 'overdue'].includes(inv.status)) throw new AppError(400, `Invoice ${inv.number || inv.draftRef} is ${inv.status.replace('_', ' ')} and cannot receive payments`);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new AppError(422, 'Allocation amount must be positive');
  if (amount > inv.outstanding) throw new AppError(422, `Allocation exceeds the outstanding amount on ${inv.number}`, { outstanding: inv.outstanding }, 'OVER_ALLOCATION');
  inv.amountPaid += amount;
  recomputeInvoice(inv);
  inv.history.push({ by, action: 'payment_allocated', changes: { amount, outstanding: inv.outstanding } });
  await inv.save({ session });
  return inv;
}

export async function reverseAllocation(invoiceId, amount, { session, by, reason }) {
  const inv = await Invoice.findById(invoiceId).session(session);
  if (!inv) return null;
  inv.amountPaid = Math.max(0, inv.amountPaid - amount);
  recomputeInvoice(inv);
  inv.history.push({ by, action: 'payment_reversed', note: reason, changes: { amount, outstanding: inv.outstanding } });
  await inv.save({ session });
  return inv;
}

export const CATEGORY_TAX_KEY = { material: 'materialTaxBp', labour: 'labourTaxBp', design: 'designTaxBp', service: 'serviceTaxBp', additional: 'serviceTaxBp' };
