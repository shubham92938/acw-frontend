import { z } from 'zod';
import { PAYMENT_METHODS } from '../constants/enums.js';
import { CreditNote, Customer, Invoice, LedgerAdjustment, Payment, Project } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { assertProjectAccess, audit, generateNumber, getProjectScope, logActivity, prefixFor, scopeFilter } from '../services/core.js';
import { applyAllocation, reverseAllocation } from '../services/finance.js';
import { storeUploads } from '../services/files.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, created, dateRangeFilter, ok, paginate, parsePagination, searchFilter, sendCsv } from '../utils/http.js';
import { toPaise } from '../utils/money.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const num = z.union([z.string(), z.number()]);
const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));

export const schemas = {
  payment: z.object({
    customer: objectId,
    project: objectId.optional().or(z.literal('')),
    amount: num,
    date: z.coerce.date(),
    method: z.enum(PAYMENT_METHODS),
    reference: opt(120),
    notes: opt(2000),
    allocations: z.array(z.object({ invoice: objectId, amount: num })).max(50).optional(),
  }),
  allocate: z.object({ allocations: z.array(z.object({ invoice: objectId, amount: num })).min(1).max(50) }),
  void: z.object({ reason: z.string().trim().min(5, 'A reason is required').max(1000) }),
  adjustment: z.object({ customer: objectId, project: objectId.optional().or(z.literal('')), date: z.coerce.date(), direction: z.enum(['debit', 'credit']), amount: num, reason: z.string().trim().min(5).max(2000) }),
};

function parseBody(req) {
  // multipart support: allocations may arrive as a JSON string
  const b = { ...req.body };
  if (typeof b.allocations === 'string') { try { b.allocations = JSON.parse(b.allocations); } catch { throw new AppError(422, 'Invalid allocations'); } }
  return schemas.payment.parse(b);
}

/**
 * Records a payment (full, partial or advance). Allocations are validated
 * against each invoice's outstanding balance inside a transaction. Any amount not
 * allocated is kept as an advance (unallocated credit) for the customer.
 * An `Idempotency-Key` header prevents duplicate recording on retries.
 */
export async function recordPayment(req, res) {
  const b = parseBody(req);
  const key = req.get('idempotency-key')?.slice(0, 100);
  if (key) {
    const existing = await Payment.findOne({ idempotencyKey: key }).lean();
    if (existing) return ok(res, { ...existing, idempotentReplay: true });
  }
  const customer = await Customer.findById(b.customer).lean();
  if (!customer) throw notFound('Customer');
  if (b.project) {
    await assertProjectAccess(req, b.project);
    const p = await Project.findById(b.project).select('customer').lean();
    if (!p || String(p.customer) !== String(customer._id)) throw new AppError(400, 'Project does not belong to this customer');
  }
  const amount = toPaise(b.amount, { field: 'Amount' });
  if (amount <= 0) throw new AppError(422, 'Amount must be greater than zero');
  if (b.date > new Date(Date.now() + 86400_000)) throw new AppError(422, 'Payment date cannot be in the future');
  const allocations = (b.allocations || []).map((a) => ({ invoice: a.invoice, amount: toPaise(a.amount, { field: 'Allocation' }) })).filter((a) => a.amount > 0);
  const allocTotal = allocations.reduce((s, a) => s + a.amount, 0);
  if (allocTotal > amount) throw new AppError(422, 'Allocated total exceeds the payment amount', undefined, 'OVER_ALLOCATION');
  if (new Set(allocations.map((a) => a.invoice)).size !== allocations.length) throw new AppError(422, 'Each invoice can only appear once');
  const attachments = req.files?.length ? await storeUploads(req.files, { module: 'payments', customer: customer._id, project: b.project || undefined, category: 'receipt', uploadedBy: req.user._id }, { kind: 'document' }) : [];

  let payment;
  try {
    payment = await withTransaction(async (session) => {
      const appliedAlloc = [];
      for (const a of allocations) {
        const inv = await applyAllocation(a.invoice, a.amount, { customerId: customer._id, session, by: req.user._id });
        appliedAlloc.push({ invoice: inv._id, invoiceNumber: inv.number, amount: a.amount, allocatedBy: req.user._id });
      }
      const receiptNumber = await generateNumber(await prefixFor('receipt'), { session, date: b.date });
      const [p] = await Payment.create([{
        receiptNumber, customer: customer._id, project: b.project || undefined, amount, date: b.date, method: b.method, reference: b.reference, notes: b.notes,
        attachments: attachments.map((f) => f._id), allocations: appliedAlloc, allocatedAmount: allocTotal, unallocatedAmount: amount - allocTotal,
        isAdvance: allocTotal === 0, idempotencyKey: key || undefined,
        customerSnapshot: { name: customer.name, code: customer.code, phone: customer.phone, email: customer.email },
        recordedBy: req.user._id, history: [{ by: req.user._id, action: 'recorded' }],
      }], { session });
      return p;
    });
  } catch (e) {
    if (e.code === 11000 && key) {
      const existing = await Payment.findOne({ idempotencyKey: key }).lean();
      if (existing) return ok(res, { ...existing, idempotentReplay: true });
    }
    throw e;
  }
  if (payment.project) await logActivity({ project: payment.project, type: 'payment', message: `Payment ${payment.receiptNumber} received`, actor: req.user._id, entityType: 'Payment', entityId: payment._id });
  await audit(req, { action: 'payments.recorded', module: 'payments', entityType: 'Payment', entityId: payment._id, summary: `Recorded ${payment.receiptNumber} from ${customer.name}`, changes: { amount, allocations: payment.allocations.map((a) => ({ invoice: a.invoiceNumber, amount: a.amount })) } });
  created(res, payment);
}

/** Allocates an existing payment's unallocated (advance) balance to invoices. */
export async function allocatePayment(req, res) {
  const id = assertObjectId(req.params.id);
  const payment = await withTransaction(async (session) => {
    const p = await Payment.findById(id).session(session);
    if (!p || p.status !== 'recorded') throw notFound('Payment');
    const allocations = req.body.allocations.map((a) => ({ invoice: a.invoice, amount: toPaise(a.amount, { field: 'Allocation' }) }));
    const total = allocations.reduce((s, a) => s + a.amount, 0);
    if (total > p.unallocatedAmount) throw new AppError(422, 'Allocation exceeds the available advance balance', { available: p.unallocatedAmount }, 'OVER_ALLOCATION');
    for (const a of allocations) {
      const inv = await applyAllocation(a.invoice, a.amount, { customerId: p.customer, session, by: req.user._id });
      p.allocations.push({ invoice: inv._id, invoiceNumber: inv.number, amount: a.amount, allocatedBy: req.user._id });
    }
    p.allocatedAmount += total;
    p.unallocatedAmount -= total;
    p.history.push({ by: req.user._id, action: 'allocated', changes: { total } });
    await p.save({ session });
    return p;
  });
  await audit(req, { action: 'payments.allocated', module: 'payments', entityType: 'Payment', entityId: payment._id, summary: `Allocated advance from ${payment.receiptNumber}` });
  ok(res, payment);
}

export async function voidPayment(req, res) {
  const id = assertObjectId(req.params.id);
  const payment = await withTransaction(async (session) => {
    const p = await Payment.findById(id).session(session);
    if (!p) throw notFound('Payment');
    if (p.status === 'voided') throw new AppError(400, 'Payment is already voided');
    for (const a of p.allocations) await reverseAllocation(a.invoice, a.amount, { session, by: req.user._id, reason: req.body.reason });
    p.status = 'voided';
    p.voidedAt = new Date();
    p.voidedBy = req.user._id;
    p.voidReason = req.body.reason;
    p.history.push({ by: req.user._id, action: 'voided', note: req.body.reason });
    await p.save({ session });
    return p;
  });
  await audit(req, { action: 'payments.voided', module: 'payments', entityType: 'Payment', entityId: payment._id, summary: `Voided ${payment.receiptNumber}: ${req.body.reason}` });
  ok(res, payment);
}

export async function listPayments(req, res) {
  let filter = { ...searchFilter(req.query.q, ['receiptNumber', 'reference', 'customerSnapshot.name']), ...dateRangeFilter('date', req.query.from, req.query.to) };
  if (req.query.customer) filter.customer = assertObjectId(req.query.customer);
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.method) filter.method = String(req.query.method);
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.advance === 'true') { filter.unallocatedAmount = { $gt: 0 }; filter.status = 'recorded'; }
  const scope = await scopeFilter(req, {});
  if (scope.project) filter.project = filter.project || scope.project;
  if (req.query.format === 'csv') {
    const rows = await Payment.find(filter).sort({ date: -1 }).limit(10000).lean();
    return sendCsv(res, 'acw-payments.csv', rows, [
      { label: 'Receipt', value: 'receiptNumber' }, { label: 'Date', value: 'date' }, { label: 'Customer', value: (r) => r.customerSnapshot?.name }, { label: 'Method', value: 'method' },
      { label: 'Reference', value: 'reference' }, { label: 'Amount (INR)', value: (r) => (r.amount / 100).toFixed(2) }, { label: 'Allocated (INR)', value: (r) => (r.allocatedAmount / 100).toFixed(2) },
      { label: 'Advance (INR)', value: (r) => (r.unallocatedAmount / 100).toFixed(2) }, { label: 'Invoices', value: (r) => r.allocations.map((a) => a.invoiceNumber).join(' ') }, { label: 'Status', value: 'status' },
    ]);
  }
  const pg = parsePagination(req.query);
  const { items, meta } = await paginate(Payment, filter, pg, { sort: { date: -1, createdAt: -1 }, populate: [{ path: 'project', select: 'name code' }, { path: 'recordedBy', select: 'name' }] });
  const [summary] = await Payment.aggregate([{ $match: { ...filter, status: 'recorded' } }, { $group: { _id: null, total: { $sum: '$amount' }, advance: { $sum: '$unallocatedAmount' }, count: { $sum: 1 } } }]);
  ok(res, items, { ...meta, summary: summary || { total: 0, advance: 0, count: 0 } });
}

export async function getPayment(req, res) {
  const p = await Payment.findById(assertObjectId(req.params.id)).populate('customer', 'name code phone email address').populate('project', 'name code').populate('recordedBy', 'name').populate('voidedBy', 'name').populate('attachments', 'originalName mimeType size').populate('allocations.invoice', 'number category totals outstanding status').lean();
  if (!p) throw notFound('Payment');
  if (p.project) await assertProjectAccess(req, p.project._id);
  ok(res, p);
}

// ====================== Customer ledger ======================
/** Builds a chronological running-balance ledger: debit = amount owed by customer, credit = amount received/credited. */
export async function buildLedger(customerId, { projectId, from, to } = {}) {
  const customer = await Customer.findById(customerId).lean();
  if (!customer) throw notFound('Customer');
  const pf = projectId ? { project: projectId } : {};
  const [invoices, payments, creditNotes, adjustments] = await Promise.all([
    Invoice.find({ customer: customerId, status: { $nin: ['draft'] }, ...pf }).select('number category invoiceDate issuedAt totals status cancelledAt cancellationReason project projectSnapshot').lean(),
    Payment.find({ customer: customerId, ...pf }).select('receiptNumber date amount method reference status voidedAt voidReason allocations project').lean(),
    CreditNote.find({ customer: customerId, ...pf }).lean(),
    LedgerAdjustment.find({ customer: customerId, ...pf }).populate('createdBy', 'name').lean(),
  ]);
  const entries = [];
  if (!projectId && customer.openingBalance) {
    entries.push({ date: customer.openingBalanceDate || customer.createdAt, type: 'opening', ref: 'Opening balance', description: 'Opening balance', debit: customer.openingBalance > 0 ? customer.openingBalance : 0, credit: customer.openingBalance < 0 ? -customer.openingBalance : 0 });
  }
  for (const i of invoices) {
    entries.push({ date: i.invoiceDate, type: 'invoice', ref: i.number, id: i._id, description: `${i.category[0].toUpperCase()}${i.category.slice(1)} invoice${i.projectSnapshot?.name ? ` · ${i.projectSnapshot.name}` : ''}`, debit: i.totals.grandTotal, credit: 0 });
    if (i.status === 'cancelled') entries.push({ date: i.cancelledAt, type: 'invoice_cancelled', ref: i.number, id: i._id, description: `Invoice cancelled — ${i.cancellationReason || ''}`, debit: 0, credit: i.totals.grandTotal });
  }
  for (const p of payments) {
    entries.push({ date: p.date, type: 'payment', ref: p.receiptNumber, id: p._id, description: `Payment received (${p.method.replace('_', ' ')})${p.reference ? ` · ${p.reference}` : ''}${p.allocations.length ? '' : ' · advance'}`, debit: 0, credit: p.amount });
    if (p.status === 'voided') entries.push({ date: p.voidedAt, type: 'payment_voided', ref: p.receiptNumber, id: p._id, description: `Payment voided — ${p.voidReason || ''}`, debit: p.amount, credit: 0 });
  }
  for (const c of creditNotes) entries.push({ date: c.date, type: 'credit_note', ref: c.number, id: c._id, description: `Credit note on ${c.invoiceNumber} — ${c.reason}`, debit: 0, credit: c.amount });
  for (const a of adjustments) entries.push({ date: a.date, type: 'adjustment', ref: 'ADJ', id: a._id, description: `Adjustment — ${a.reason} (by ${a.createdBy?.name || 'admin'})`, debit: a.direction === 'debit' ? a.amount : 0, credit: a.direction === 'credit' ? a.amount : 0 });
  entries.sort((x, y) => new Date(x.date) - new Date(y.date) || (x.type === 'opening' ? -1 : 0));
  let balance = 0;
  let openingForRange = 0;
  const out = [];
  for (const e of entries) {
    balance += e.debit - e.credit;
    if (from && new Date(e.date) < new Date(from)) { openingForRange = balance; continue; }
    if (to && new Date(e.date) > new Date(new Date(to).setHours(23, 59, 59, 999))) continue;
    out.push({ ...e, balance });
  }
  const totals = out.reduce((t, e) => ({ debit: t.debit + e.debit, credit: t.credit + e.credit }), { debit: 0, credit: 0 });
  const advance = payments.filter((p) => p.status === 'recorded').reduce((s, p) => s + (p.amount - p.allocations.reduce((x, a) => x + a.amount, 0)), 0);
  return { customer: { _id: customer._id, name: customer.name, code: customer.code, phone: customer.phone, email: customer.email, address: customer.address, gstin: customer.gstin }, openingBalance: openingForRange, entries: out, totals, closingBalance: balance, advanceAvailable: advance };
}

export async function customerLedger(req, res) {
  const cid = assertObjectId(req.params.customerId);
  const scope = await getProjectScope(req);
  if (scope !== null && !(await Project.exists({ _id: { $in: scope }, customer: cid }))) throw new AppError(403, 'You do not have access to this customer', undefined, 'FORBIDDEN');
  const ledger = await buildLedger(cid, { projectId: req.query.project ? assertObjectId(req.query.project) : undefined, from: req.query.from, to: req.query.to });
  if (req.query.format === 'csv') {
    return sendCsv(res, `acw-ledger-${ledger.customer.code}.csv`, ledger.entries, [
      { label: 'Date', value: 'date' }, { label: 'Reference', value: 'ref' }, { label: 'Description', value: 'description' },
      { label: 'Debit (INR)', value: (r) => (r.debit / 100).toFixed(2) }, { label: 'Credit (INR)', value: (r) => (r.credit / 100).toFixed(2) }, { label: 'Balance (INR)', value: (r) => (r.balance / 100).toFixed(2) },
    ]);
  }
  ok(res, ledger);
}

export async function ledgerOverview(req, res) {
  const match = { status: { $in: ['issued', 'partially_paid', 'overdue'] } };
  const scope = await scopeFilter(req, {});
  if (scope.project) match.project = scope.project;
  const rows = await Invoice.aggregate([
    { $match: match },
    { $group: { _id: '$customer', outstanding: { $sum: '$outstanding' }, overdue: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, '$outstanding', 0] } }, invoices: { $sum: 1 }, oldestDue: { $min: '$dueDate' } } },
    { $lookup: { from: 'customers', localField: '_id', foreignField: '_id', as: 'customer' } },
    { $unwind: '$customer' },
    { $project: { outstanding: 1, overdue: 1, invoices: 1, oldestDue: 1, 'customer._id': 1, 'customer.name': 1, 'customer.code': 1, 'customer.phone': 1 } },
    { $sort: { outstanding: -1 } },
  ]);
  const advances = await Payment.aggregate([{ $match: { status: 'recorded', unallocatedAmount: { $gt: 0 } } }, { $group: { _id: '$customer', advance: { $sum: '$unallocatedAmount' } } }]);
  // ageing buckets
  const now = Date.now();
  const invs = await Invoice.find(match).select('outstanding dueDate customer').lean();
  const ageing = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 };
  for (const i of invs) {
    const days = Math.floor((now - new Date(i.dueDate).getTime()) / 86400_000);
    if (days <= 0) ageing.current += i.outstanding; else if (days <= 30) ageing.d1_30 += i.outstanding; else if (days <= 60) ageing.d31_60 += i.outstanding; else if (days <= 90) ageing.d61_90 += i.outstanding; else ageing.d90_plus += i.outstanding;
  }
  ok(res, { customers: rows.map((r) => ({ ...r, advance: advances.find((a) => String(a._id) === String(r._id))?.advance || 0 })), ageing, totalOutstanding: rows.reduce((s, r) => s + r.outstanding, 0), totalAdvance: advances.reduce((s, a) => s + a.advance, 0) });
}

export async function createAdjustment(req, res) {
  const amount = toPaise(req.body.amount, { field: 'Amount' });
  const customer = await Customer.findById(req.body.customer).lean();
  if (!customer) throw notFound('Customer');
  const a = await LedgerAdjustment.create({ ...req.body, project: req.body.project || undefined, amount, createdBy: req.user._id });
  await audit(req, { action: 'ledger.adjustment', module: 'ledger', entityType: 'LedgerAdjustment', entityId: a._id, summary: `Ledger ${a.direction} adjustment for ${customer.name}: ${a.reason}`, changes: { amount, direction: a.direction } });
  created(res, a);
}
