import { z } from 'zod';
import {
  ATTENDANCE_STATUSES, EXPENSE_CATEGORIES, ISSUE_PRIORITIES, ISSUE_STATUSES, LABOUR_CATEGORIES, PAYMENT_METHODS, VISIT_STATUSES,
} from '../constants/enums.js';
import {
  AdditionalWorkRequest, DailyWorkRegister, DelayRecord, Expense, Labour, LabourAttendance, LabourPayment, Project, ProjectStage, SiteIssue, SiteVisit,
} from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { assertProjectAccess, audit, generateNumber, logActivity, notifyUsers, scopeFilter } from '../services/core.js';
import { storeUploads } from '../services/files.js';
import { hasPermission } from '../constants/permissions.js';
import { AppError, forbidden, notFound } from '../utils/AppError.js';
import { assertObjectId, created, dateRangeFilter, ok, paginate, parsePagination, searchFilter, sendCsv, startOfDayUTC } from '../utils/http.js';
import { toPaise } from '../utils/money.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const num = z.union([z.string(), z.number()]);
const bool = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);
const date = z.coerce.date();
const optDate = z.coerce.date().optional().or(z.literal('').transform(() => undefined));

export const schemas = {
  expense: z.object({
    project: objectId.optional().or(z.literal('')), category: z.enum(EXPENSE_CATEGORIES), description: z.string().trim().min(2, 'Description is required').max(1000),
    amount: num, date, paymentMethod: z.enum(PAYMENT_METHODS), paymentReference: opt(120), paidTo: z.string().trim().min(2, 'Paid to is required').max(200),
    notes: opt(2000), billable: bool.optional(), submit: bool.optional(),
  }),
  expenseDecision: z.object({ approve: z.boolean(), reason: opt(1000) }),
  labour: z.object({
    name: z.string().trim().min(2).max(160), type: z.enum(['worker', 'contractor']).optional(), category: z.enum(LABOUR_CATEGORIES), phone: opt(20),
    contractor: objectId.optional().or(z.literal('')), rateType: z.enum(['daily', 'agreed']).optional(), dailyRate: num.optional(), overtimeHourlyRate: num.optional().or(z.literal('')),
    agreedAmount: num.optional().or(z.literal('')), projects: z.array(objectId).max(50).optional(), idProofNumber: opt(60), address: opt(300), status: z.enum(['active', 'inactive']).optional(), notes: opt(1000),
  }),
  attendance: z.object({
    project: objectId, date,
    entries: z.array(z.object({ labour: objectId, status: z.enum(ATTENDANCE_STATUSES), overtimeHours: z.coerce.number().min(0).max(16).optional(), notes: opt(500) })).min(1).max(300),
  }),
  labourPayment: z.object({
    labour: objectId, project: objectId.optional().or(z.literal('')), amount: num, date, method: z.enum(PAYMENT_METHODS), reference: opt(120),
    periodFrom: optDate, periodTo: optDate, notes: opt(1000),
  }),
  dpr: z.object({
    project: objectId, date, workCategory: opt(120), stage: objectId.optional().or(z.literal('')), workCompleted: z.string().trim().min(3, 'Describe the work completed').max(4000),
    workLocation: opt(300), labourSummary: opt(1000), labourCount: z.coerce.number().int().min(0).max(1000).optional(), workHours: z.coerce.number().min(0).max(24).optional().or(z.literal('').transform(() => undefined)),
    labourCost: num.optional().or(z.literal('')), materialsUsed: opt(2000), deliveriesReceived: opt(2000), workQuantity: opt(300), observations: opt(3000), issues: opt(3000),
    nextDayPlan: opt(2000), weather: opt(120), stageProgress: z.coerce.number().int().min(0).max(100).optional().or(z.literal('').transform(() => undefined)), submit: bool.optional(),
  }),
  dprReview: z.object({ action: z.enum(['approve', 'request_correction', 'mark_reviewed']), note: opt(2000) }),
  visit: z.object({
    project: objectId, scheduledAt: date, endAt: optDate, visitor: objectId.optional().or(z.literal('')), visitorName: opt(160), purpose: z.string().trim().min(3).max(300),
    instructions: opt(2000), notifyCustomer: bool.optional(),
  }),
  visitUpdate: z.object({
    status: z.enum(VISIT_STATUSES).optional(), scheduledAt: optDate, endAt: optDate, visitor: objectId.optional().or(z.literal('')), purpose: opt(300), instructions: opt(2000),
    observations: opt(4000), customerFeedback: opt(2000), issuesFound: opt(2000), recommendations: opt(2000), followUpDate: optDate,
  }),
  issue: z.object({
    project: objectId, title: z.string().trim().min(3).max(200), description: opt(4000), priority: z.enum(ISSUE_PRIORITIES).optional(), responsible: objectId.optional().or(z.literal('')), dueDate: optDate,
  }),
  issueUpdate: z.object({ title: opt(200), description: opt(4000), priority: z.enum(ISSUE_PRIORITIES).optional(), responsible: objectId.optional().or(z.literal('')), dueDate: optDate, status: z.enum(ISSUE_STATUSES).optional(), resolution: opt(4000) }),
  delay: z.object({
    project: objectId, stage: objectId.optional().or(z.literal('')), activity: z.string().trim().min(3).max(300), reason: z.string().trim().min(3).max(2000),
    responsibleParty: z.enum(['acw', 'customer', 'supplier', 'contractor', 'weather', 'authority', 'other']).optional(), delayDays: z.coerce.number().int().min(0).max(3650).optional(),
    expectedImpact: opt(2000), originalDate: optDate, revisedDate: optDate, status: z.enum(['open', 'mitigated', 'resolved']).optional(), resolutionNotes: opt(2000),
  }),
  additionalWork: z.object({
    project: objectId, title: z.string().trim().min(3).max(200), originalScope: opt(2000), requestedWork: z.string().trim().min(3).max(4000),
    requestedBy: z.enum(['customer', 'acw', 'site']).optional(), estimatedCost: num.optional().or(z.literal('')),
  }),
  additionalWorkUpdate: z.object({
    action: z.enum(['estimate', 'record_customer_decision', 'start', 'complete', 'cancel']),
    estimatedCost: num.optional(), approved: z.boolean().optional(), approverName: opt(160),
    method: z.enum(['in_person', 'whatsapp', 'email', 'phone', 'signed_document', 'other']).optional(), date: optDate, note: opt(2000),
  }),
};

const parseMultipart = (schema, body) => schema.parse(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v === 'undefined' ? undefined : v])));

// ====================== Expenses ======================
export async function listExpenses(req, res) {
  let filter = { ...searchFilter(req.query.q, ['code', 'description', 'paidTo']), ...dateRangeFilter('date', req.query.from, req.query.to) };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.mine === 'true') filter.recordedBy = req.user._id;
  const scope = await scopeFilter(req, {});
  if (scope.project) filter.$or = [{ project: filter.project || scope.project }, { recordedBy: req.user._id }];
  if (req.query.format === 'csv') {
    const rows = await Expense.find(filter).sort({ date: -1 }).populate('project', 'name').limit(10000).lean();
    return sendCsv(res, 'acw-expenses.csv', rows, [
      { label: 'Ref', value: 'code' }, { label: 'Date', value: 'date' }, { label: 'Project', value: (r) => r.project?.name || 'General' }, { label: 'Category', value: 'category' },
      { label: 'Description', value: 'description' }, { label: 'Paid to', value: 'paidTo' }, { label: 'Method', value: 'paymentMethod' }, { label: 'Amount (INR)', value: (r) => (r.amount / 100).toFixed(2) }, { label: 'Status', value: 'status' },
    ]);
  }
  const pg = parsePagination(req.query);
  const { items, meta } = await paginate(Expense, filter, pg, { sort: { date: -1, createdAt: -1 }, populate: [{ path: 'project', select: 'name code' }, { path: 'recordedBy', select: 'name' }] });
  const byCat = await Expense.aggregate([{ $match: { ...filter, status: 'approved' } }, { $group: { _id: '$category', amount: { $sum: '$amount' } } }]);
  const byStatus = await Expense.aggregate([{ $match: filter }, { $group: { _id: '$status', amount: { $sum: '$amount' }, n: { $sum: 1 } } }]);
  ok(res, items, { ...meta, byCategory: Object.fromEntries(byCat.map((c) => [c._id, c.amount])), byStatus: Object.fromEntries(byStatus.map((s) => [s._id, { amount: s.amount, count: s.n }])) });
}

export async function getExpense(req, res) {
  const e = await Expense.findById(assertObjectId(req.params.id)).populate('project', 'name code').populate('recordedBy', 'name').populate('approvedBy', 'name').populate('receipts', 'originalName mimeType size').populate('history.by', 'name').lean();
  if (!e) throw notFound('Expense');
  if (e.project) await assertProjectAccess(req, e.project._id);
  ok(res, e);
}

export async function createExpense(req, res) {
  const b = parseMultipart(schemas.expense, req.body);
  if (b.project) await assertProjectAccess(req, b.project);
  if (b.date > new Date(Date.now() + 86400_000)) throw new AppError(422, 'Expense date cannot be in the future');
  const amount = toPaise(b.amount, { field: 'Amount' });
  if (amount <= 0) throw new AppError(422, 'Amount must be greater than zero');
  const code = await generateNumber('EXP-', { padding: 4 });
  const receipts = req.files?.length ? await storeUploads(req.files, { module: 'expenses', project: b.project || undefined, category: 'expense_receipt', uploadedBy: req.user._id }, { kind: 'document' }) : [];
  const autoApprove = hasPermission(req.user, 'expenses:approve') && b.submit !== false;
  const e = await Expense.create({
    ...b, project: b.project || undefined, amount, code, receipts: receipts.map((r) => r._id),
    status: b.submit === false ? 'draft' : autoApprove ? 'approved' : 'pending',
    approvedBy: autoApprove ? req.user._id : undefined, approvedAt: autoApprove ? new Date() : undefined,
    recordedBy: req.user._id, history: [{ by: req.user._id, action: 'recorded' }],
  });
  if (e.status === 'pending') {
    const { notifyPermission } = await import('../services/core.js');
    await notifyPermission('expenses:approve', { type: 'approval', title: `Expense ${code} awaiting approval`, message: `${e.description} · ₹${(amount / 100).toLocaleString('en-IN')}`, link: `/expenses/${e._id}` });
  }
  if (e.project) await logActivity({ project: e.project, type: 'expense', message: `Expense ${code} recorded (${e.category})`, actor: req.user._id });
  await audit(req, { action: 'expenses.created', module: 'expenses', entityType: 'Expense', entityId: e._id, summary: `Recorded expense ${code}`, changes: { amount, status: e.status } });
  created(res, e);
}

export async function updateExpense(req, res) {
  const e = await Expense.findById(assertObjectId(req.params.id));
  if (!e) throw notFound('Expense');
  if (e.project) await assertProjectAccess(req, e.project);
  if (e.status === 'approved' && !hasPermission(req.user, 'expenses:approve')) throw forbidden('Approved expenses can only be edited by approvers');
  if (e.labourPayment) throw new AppError(400, 'This expense was generated by a labour payment and cannot be edited directly');
  const b = parseMultipart(schemas.expense.partial(), req.body);
  const before = { amount: e.amount, category: e.category, status: e.status };
  if (b.amount !== undefined) e.amount = toPaise(b.amount, { field: 'Amount' });
  for (const k of ['category', 'description', 'date', 'paymentMethod', 'paymentReference', 'paidTo', 'notes', 'billable']) if (b[k] !== undefined) e[k] = b[k];
  if (b.project !== undefined) e.project = b.project || undefined;
  if (req.files?.length) {
    const receipts = await storeUploads(req.files, { module: 'expenses', project: e.project, category: 'expense_receipt', uploadedBy: req.user._id }, { kind: 'document' });
    e.receipts.push(...receipts.map((r) => r._id));
  }
  if (e.status === 'rejected' || (e.status === 'draft' && b.submit)) e.status = 'pending';
  e.history.push({ by: req.user._id, action: 'updated', changes: { before, after: { amount: e.amount, category: e.category } } });
  await e.save();
  await audit(req, { action: 'expenses.updated', module: 'expenses', entityType: 'Expense', entityId: e._id, summary: `Updated expense ${e.code}`, changes: { before, after: { amount: e.amount, category: e.category, status: e.status } } });
  ok(res, e);
}

export async function decideExpense(req, res) {
  const e = await Expense.findById(assertObjectId(req.params.id));
  if (!e) throw notFound('Expense');
  if (e.status !== 'pending') throw new AppError(400, `Only pending expenses can be approved or rejected (current: ${e.status})`);
  if (!req.body.approve && !req.body.reason) throw new AppError(422, 'Please give a reason for rejection');
  e.status = req.body.approve ? 'approved' : 'rejected';
  e.approvedBy = req.user._id;
  e.approvedAt = new Date();
  e.rejectionReason = req.body.approve ? undefined : req.body.reason;
  e.history.push({ by: req.user._id, action: e.status, note: req.body.reason });
  await e.save();
  await notifyUsers([e.recordedBy].filter((u) => String(u) !== String(req.user._id)), { type: 'approval', title: `Expense ${e.code} ${e.status}`, message: req.body.reason || e.description, link: `/expenses/${e._id}` });
  await audit(req, { action: `expenses.${e.status}`, module: 'expenses', entityType: 'Expense', entityId: e._id, summary: `${e.status === 'approved' ? 'Approved' : 'Rejected'} expense ${e.code}` });
  ok(res, e);
}

// ====================== Labour ======================
export async function listLabour(req, res) {
  const filter = { ...searchFilter(req.query.q, ['name', 'code', 'phone']) };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.project) filter.projects = assertObjectId(req.query.project);
  if (req.query.type) filter.type = String(req.query.type);
  const items = await Labour.find(filter).sort({ name: 1 }).limit(1000).populate('contractor', 'name').populate('projects', 'name code').lean();
  ok(res, items);
}

function labourMoney(b) {
  const out = { ...b };
  for (const k of ['dailyRate', 'overtimeHourlyRate', 'agreedAmount']) {
    if (b[k] !== undefined) out[k] = b[k] === '' ? (k === 'agreedAmount' ? undefined : 0) : toPaise(b[k], { field: k });
  }
  if (out.contractor === '') out.contractor = undefined;
  return out;
}

export async function createLabour(req, res) {
  const code = await generateNumber('LBR-', { padding: 4 });
  const l = await Labour.create({ ...labourMoney(req.body), code, createdBy: req.user._id });
  await audit(req, { action: 'labour.created', module: 'labour', entityType: 'Labour', entityId: l._id, summary: `Added labour ${l.code} · ${l.name}` });
  created(res, l);
}

export async function updateLabour(req, res) {
  const l = await Labour.findById(assertObjectId(req.params.id));
  if (!l) throw notFound('Labour');
  const before = { dailyRate: l.dailyRate, status: l.status };
  Object.assign(l, labourMoney(req.body));
  await l.save();
  await audit(req, { action: 'labour.updated', module: 'labour', entityType: 'Labour', entityId: l._id, summary: `Updated labour ${l.code}`, changes: { before, after: { dailyRate: l.dailyRate, status: l.status } } });
  ok(res, l);
}

/** Wage per attendance status: Present = full day, Half Day = half, others = 0, plus overtime. */
export function computeWage(status, dailyRate, overtimeHours = 0, otRate = 0) {
  const base = status === 'present' ? dailyRate : status === 'half_day' ? Math.round(dailyRate / 2) : 0;
  const ot = ['present', 'half_day'].includes(status) ? Math.round(overtimeHours * otRate) : 0;
  return base + ot;
}

export async function getAttendance(req, res) {
  const pid = assertObjectId(req.query.project);
  await assertProjectAccess(req, pid);
  const from = startOfDayUTC(req.query.from || req.query.date || new Date());
  const to = startOfDayUTC(req.query.to || req.query.date || new Date());
  const [records, labour] = await Promise.all([
    LabourAttendance.find({ project: pid, date: { $gte: from, $lte: to } }).populate('labour', 'name code category').populate('recordedBy', 'name').sort({ date: 1 }).lean(),
    Labour.find({ projects: pid, status: 'active' }).select('name code category dailyRate overtimeHourlyRate type').sort({ name: 1 }).lean(),
  ]);
  const summary = { present: 0, absent: 0, half_day: 0, leave: 0, holiday: 0, wages: 0 };
  for (const r of records) { summary[r.status] += 1; summary.wages += r.wage; }
  ok(res, { records, labour, summary });
}

/** Bulk attendance entry. Duplicate entry for the same labour + date is prevented (unique index) – existing ones are updated. */
export async function saveAttendance(req, res) {
  const { project, entries } = req.body;
  const pid = assertObjectId(project);
  await assertProjectAccess(req, pid);
  const day = startOfDayUTC(req.body.date);
  if (day > startOfDayUTC(new Date(Date.now() + 86400_000))) throw new AppError(422, 'Attendance cannot be recorded for future dates');
  const ids = [...new Set(entries.map((e) => e.labour))];
  if (ids.length !== entries.length) throw new AppError(422, 'Each worker can only appear once per day');
  const labour = await Labour.find({ _id: { $in: ids } }).lean();
  if (labour.length !== ids.length) throw notFound('Labour');
  const result = await withTransaction(async (session) => {
    let createdN = 0; let updatedN = 0;
    for (const e of entries) {
      const l = labour.find((x) => String(x._id) === e.labour);
      const other = await LabourAttendance.findOne({ labour: l._id, date: day }).session(session);
      if (other && String(other.project) !== String(pid)) throw new AppError(409, `${l.name} is already marked on another project for this date`, undefined, 'CONFLICT');
      const wage = computeWage(e.status, l.dailyRate || 0, e.overtimeHours || 0, l.overtimeHourlyRate || 0);
      if (other) {
        Object.assign(other, { status: e.status, overtimeHours: e.overtimeHours || 0, notes: e.notes, wage, rateSnapshot: l.dailyRate, overtimeRateSnapshot: l.overtimeHourlyRate, recordedBy: req.user._id });
        await other.save({ session });
        updatedN++;
      } else {
        await LabourAttendance.create([{ project: pid, labour: l._id, date: day, status: e.status, overtimeHours: e.overtimeHours || 0, notes: e.notes, wage, rateSnapshot: l.dailyRate, overtimeRateSnapshot: l.overtimeHourlyRate, recordedBy: req.user._id }], { session });
        createdN++;
      }
    }
    return { created: createdN, updated: updatedN };
  });
  await logActivity({ project: pid, type: 'attendance', message: `Attendance saved for ${day.toISOString().slice(0, 10)} (${entries.length} workers)`, actor: req.user._id });
  await audit(req, { action: 'labour.attendance_saved', module: 'labour', entityType: 'Project', entityId: pid, summary: `Attendance ${day.toISOString().slice(0, 10)}: ${result.created} new, ${result.updated} updated` });
  ok(res, result);
}

export async function wageSummary(req, res) {
  const match = { ...dateRangeFilter('date', req.query.from, req.query.to) };
  if (req.query.project) { match.project = assertObjectId(req.query.project); await assertProjectAccess(req, match.project); }
  const scope = await scopeFilter(req, {});
  if (!match.project && scope.project) match.project = scope.project;
  const rows = await LabourAttendance.aggregate([
    { $match: match },
    { $group: { _id: '$labour', days: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, { $cond: [{ $eq: ['$status', 'half_day'] }, 0.5, 0] }] } }, overtime: { $sum: '$overtimeHours' }, wages: { $sum: '$wage' }, absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } } } },
    { $lookup: { from: Labour.collection.name, localField: '_id', foreignField: '_id', as: 'labour' } }, { $unwind: '$labour' },
    { $project: { days: 1, overtime: 1, wages: 1, absent: 1, 'labour._id': 1, 'labour.name': 1, 'labour.code': 1, 'labour.category': 1, 'labour.dailyRate': 1 } },
  ]);
  const payMatch = { ...dateRangeFilter('date', req.query.from, req.query.to) };
  if (match.project) payMatch.project = match.project;
  const paid = await LabourPayment.aggregate([{ $match: payMatch }, { $group: { _id: '$labour', paid: { $sum: '$amount' } } }]);
  const out = rows.map((r) => {
    const p = paid.find((x) => String(x._id) === String(r._id))?.paid || 0;
    return { ...r, paid: p, balance: r.wages - p };
  });
  ok(res, { rows: out, totals: out.reduce((t, r) => ({ wages: t.wages + r.wages, paid: t.paid + r.paid, balance: t.balance + r.balance }), { wages: 0, paid: 0, balance: 0 }) });
}

/** Labour payment also records an approved labour expense in the same transaction. */
export async function recordLabourPayment(req, res) {
  const b = req.body;
  const l = await Labour.findById(b.labour).lean();
  if (!l) throw notFound('Labour');
  if (b.project) await assertProjectAccess(req, b.project);
  const amount = toPaise(b.amount, { field: 'Amount' });
  const result = await withTransaction(async (session) => {
    const code = await generateNumber('LPAY-', { session, padding: 4 });
    const [lp] = await LabourPayment.create([{ ...b, project: b.project || undefined, amount, code, recordedBy: req.user._id }], { session });
    const expCode = await generateNumber('EXP-', { session, padding: 4 });
    const [exp] = await Expense.create([{
      code: expCode, project: b.project || undefined, category: 'labour', description: `Labour payment ${code} — ${l.name}`, amount, date: b.date, paymentMethod: b.method,
      paymentReference: b.reference, paidTo: l.name, status: hasPermission(req.user, 'expenses:approve') ? 'approved' : 'pending', labourPayment: lp._id, recordedBy: req.user._id,
      approvedBy: hasPermission(req.user, 'expenses:approve') ? req.user._id : undefined, approvedAt: hasPermission(req.user, 'expenses:approve') ? new Date() : undefined,
      history: [{ by: req.user._id, action: 'recorded', note: 'Generated from labour payment' }],
    }], { session });
    lp.expense = exp._id;
    await lp.save({ session });
    return lp;
  });
  await audit(req, { action: 'labour.payment', module: 'labour', entityType: 'LabourPayment', entityId: result._id, summary: `Paid ${l.name} (${result.code})`, changes: { amount } });
  created(res, result);
}

export async function listLabourPayments(req, res) {
  const filter = { ...dateRangeFilter('date', req.query.from, req.query.to) };
  if (req.query.labour) filter.labour = assertObjectId(req.query.labour);
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  ok(res, await LabourPayment.find(filter).sort({ date: -1 }).limit(500).populate('labour', 'name code').populate('project', 'name code').populate('recordedBy', 'name').lean());
}

// ====================== Daily work register (DPR) ======================
export async function listDprs(req, res) {
  let filter = { ...dateRangeFilter('date', req.query.from, req.query.to), ...searchFilter(req.query.q, ['code', 'workCompleted', 'workCategory']) };
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.status) filter.status = String(req.query.status);
  filter = await scopeFilter(req, filter);
  const pg = parsePagination(req.query);
  const { items, meta } = await paginate(DailyWorkRegister, filter, pg, { sort: { date: -1, createdAt: -1 }, populate: [{ path: 'project', select: 'name code' }, { path: 'createdBy', select: 'name' }, { path: 'stage', select: 'name' }], select: '-history' });
  const counts = await DailyWorkRegister.aggregate([{ $match: await scopeFilter(req, {}) }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  ok(res, items, { ...meta, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}

export async function getDpr(req, res) {
  const d = await DailyWorkRegister.findById(assertObjectId(req.params.id)).populate('project', 'name code siteAddress customer').populate('createdBy', 'name').populate('supervisor', 'name').populate('reviewedBy', 'name').populate('stage', 'name progress').populate('photos', 'originalName mimeType size').populate('history.by', 'name').lean();
  if (!d) throw notFound('Daily report');
  await assertProjectAccess(req, d.project._id);
  if (!hasPermission(req.user, 'expenses:view') && !hasPermission(req.user, 'invoices:view')) delete d.labourCost;
  ok(res, d);
}

export async function createDpr(req, res) {
  const b = parseMultipart(schemas.dpr, req.body);
  const pid = assertObjectId(b.project);
  await assertProjectAccess(req, pid);
  if (b.date > new Date(Date.now() + 86400_000)) throw new AppError(422, 'Report date cannot be in the future');
  if (b.stage && !(await ProjectStage.exists({ _id: b.stage, project: pid }))) throw new AppError(400, 'Stage does not belong to this project');
  const code = await generateNumber('DPR-', { padding: 4 });
  const photos = req.files?.length ? await storeUploads(req.files, { module: 'site_reports', project: pid, category: 'site_photo', uploadedBy: req.user._id }, { kind: 'image' }) : [];
  const d = await DailyWorkRegister.create({
    ...b, code, project: pid, stage: b.stage || undefined, labourCost: b.labourCost ? toPaise(b.labourCost, { field: 'Labour cost' }) : 0,
    photos: photos.map((p) => p._id), supervisor: req.user._id, status: b.submit === false ? 'draft' : 'submitted', submittedAt: b.submit === false ? undefined : new Date(),
    stageProgressUpdate: b.stage && b.stageProgress !== undefined ? { stage: b.stage, progress: b.stageProgress } : undefined,
    createdBy: req.user._id, history: [{ by: req.user._id, action: b.submit === false ? 'draft_saved' : 'submitted' }],
  });
  const project = await Project.findById(pid).select('manager name').lean();
  if (d.status === 'submitted') await notifyUsers([project.manager].filter((u) => String(u) !== String(req.user._id)), { type: 'approval', title: `Daily report submitted: ${project.name}`, message: `${d.code} · ${new Date(d.date).toLocaleDateString('en-IN')}`, link: `/site/reports/${d._id}` });
  await logActivity({ project: pid, type: 'dpr', message: `Daily report ${code} ${d.status === 'draft' ? 'drafted' : 'submitted'}`, actor: req.user._id, entityType: 'DailyWorkRegister', entityId: d._id });
  await audit(req, { action: 'siteOps.dpr_created', module: 'siteOps', entityType: 'DailyWorkRegister', entityId: d._id, summary: `Daily report ${code}` });
  created(res, d);
}

export async function updateDpr(req, res) {
  const d = await DailyWorkRegister.findById(assertObjectId(req.params.id));
  if (!d) throw notFound('Daily report');
  await assertProjectAccess(req, d.project);
  if (['approved', 'reviewed'].includes(d.status) && !hasPermission(req.user, 'siteOps:approve')) throw forbidden('Reviewed reports can only be changed by approvers');
  if (String(d.createdBy) !== String(req.user._id) && !hasPermission(req.user, 'siteOps:approve')) throw forbidden('You can only edit your own reports');
  const b = parseMultipart(schemas.dpr.partial(), req.body);
  delete b.project;
  if (b.labourCost !== undefined) b.labourCost = b.labourCost === '' ? 0 : toPaise(b.labourCost, { field: 'Labour cost' });
  if (b.stage === '') b.stage = undefined;
  const submit = b.submit; delete b.submit;
  Object.assign(d, b);
  if (b.stage && b.stageProgress !== undefined) d.stageProgressUpdate = { stage: b.stage, progress: b.stageProgress };
  if (req.files?.length) {
    const photos = await storeUploads(req.files, { module: 'site_reports', project: d.project, category: 'site_photo', uploadedBy: req.user._id }, { kind: 'image' });
    d.photos.push(...photos.map((p) => p._id));
  }
  if (submit && ['draft', 'correction_requested'].includes(d.status)) { d.status = 'submitted'; d.submittedAt = new Date(); }
  d.history.push({ by: req.user._id, action: submit ? 'resubmitted' : 'updated' });
  await d.save();
  await audit(req, { action: 'siteOps.dpr_updated', module: 'siteOps', entityType: 'DailyWorkRegister', entityId: d._id, summary: `Updated daily report ${d.code}` });
  ok(res, d);
}

export async function reviewDpr(req, res) {
  const d = await DailyWorkRegister.findById(assertObjectId(req.params.id));
  if (!d) throw notFound('Daily report');
  await assertProjectAccess(req, d.project);
  if (!['submitted', 'reviewed'].includes(d.status)) throw new AppError(400, 'Only submitted reports can be reviewed');
  const { action, note } = req.body;
  if (action === 'request_correction' && !note) throw new AppError(422, 'Explain what needs correction');
  d.status = action === 'approve' ? 'approved' : action === 'mark_reviewed' ? 'reviewed' : 'correction_requested';
  d.reviewNote = note;
  d.reviewedBy = req.user._id;
  d.reviewedAt = new Date();
  d.history.push({ by: req.user._id, action: d.status, note });
  await d.save();
  if (d.status === 'approved' && d.stageProgressUpdate?.stage) {
    const st = await ProjectStage.findById(d.stageProgressUpdate.stage);
    if (st && st.status !== 'completed' && d.stageProgressUpdate.progress > st.progress) {
      st.progress = Math.min(99, d.stageProgressUpdate.progress);
      if (st.status === 'not_started') { st.status = 'in_progress'; st.actualStart = st.actualStart || d.date; }
      st.history.push({ by: req.user._id, action: 'progress_from_dpr', note: d.code, changes: { progress: st.progress } });
      await st.save();
    }
  }
  await notifyUsers([d.createdBy].filter((u) => String(u) !== String(req.user._id)), { type: 'approval', title: `Daily report ${d.code}: ${d.status.replace('_', ' ')}`, message: note || '', link: `/site/reports/${d._id}` });
  await audit(req, { action: `siteOps.dpr_${d.status}`, module: 'siteOps', entityType: 'DailyWorkRegister', entityId: d._id, summary: `${d.code} ${d.status.replace('_', ' ')}` });
  ok(res, d);
}

// ====================== Site visits ======================
export async function listVisits(req, res) {
  let filter = { ...dateRangeFilter('scheduledAt', req.query.from, req.query.to) };
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.mine === 'true') filter.visitor = req.user._id;
  filter = await scopeFilter(req, filter);
  ok(res, await SiteVisit.find(filter).sort({ scheduledAt: 1 }).limit(1000).populate('project', 'name code siteAddress').populate('visitor', 'name').lean());
}

export async function getVisit(req, res) {
  const v = await SiteVisit.findById(assertObjectId(req.params.id)).populate('project', 'name code siteAddress customer').populate('visitor', 'name phone').populate('createdBy', 'name').populate('photos', 'originalName mimeType size').lean();
  if (!v) throw notFound('Site visit');
  await assertProjectAccess(req, v.project._id);
  ok(res, v);
}

export async function createVisit(req, res) {
  const pid = assertObjectId(req.body.project);
  await assertProjectAccess(req, pid);
  const visitor = req.body.visitor || req.user._id;
  const clash = await SiteVisit.findOne({ visitor, status: 'scheduled', scheduledAt: { $gte: new Date(req.body.scheduledAt.getTime() - 3600_000), $lte: new Date(req.body.scheduledAt.getTime() + 3600_000) } }).populate('project', 'name').lean();
  const code = await generateNumber('VIS-', { padding: 4 });
  const v = await SiteVisit.create({ ...req.body, code, project: pid, visitor, createdBy: req.user._id });
  await notifyUsers([visitor].filter((u) => String(u) !== String(req.user._id)), { type: 'site_visit', title: `Site visit scheduled`, message: `${v.purpose} · ${v.scheduledAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, link: `/site/visits/${v._id}` });
  await logActivity({ project: pid, type: 'visit', message: `Site visit scheduled: ${v.purpose}`, actor: req.user._id });
  await audit(req, { action: 'siteOps.visit_scheduled', module: 'siteOps', entityType: 'SiteVisit', entityId: v._id, summary: `Scheduled visit ${code}` });
  created(res, { ...v.toObject(), warning: clash ? `The visitor already has a visit to ${clash.project?.name} within an hour of this time.` : undefined });
}

export async function updateVisit(req, res) {
  const v = await SiteVisit.findById(assertObjectId(req.params.id));
  if (!v) throw notFound('Site visit');
  await assertProjectAccess(req, v.project);
  const b = parseMultipart(schemas.visitUpdate, req.body);
  const before = { status: v.status, scheduledAt: v.scheduledAt };
  if (b.visitor === '') b.visitor = undefined;
  Object.assign(v, Object.fromEntries(Object.entries(b).filter(([, x]) => x !== undefined)));
  if (b.scheduledAt && before.status === 'scheduled' && +b.scheduledAt !== +before.scheduledAt && !b.status) v.status = 'rescheduled';
  if (v.status === 'rescheduled' && b.scheduledAt) v.status = 'scheduled';
  if (b.status === 'completed') v.completedAt = new Date();
  if (req.files?.length) {
    const photos = await storeUploads(req.files, { module: 'site_visits', project: v.project, category: 'site_photo', uploadedBy: req.user._id }, { kind: 'image' });
    v.photos.push(...photos.map((p) => p._id));
  }
  await v.save();
  if (b.status && b.status !== before.status) await logActivity({ project: v.project, type: 'visit', message: `Site visit ${v.code} ${v.status}`, actor: req.user._id });
  await audit(req, { action: 'siteOps.visit_updated', module: 'siteOps', entityType: 'SiteVisit', entityId: v._id, summary: `Updated visit ${v.code}`, changes: { before, after: { status: v.status, scheduledAt: v.scheduledAt } } });
  ok(res, v);
}

// ====================== Site issues ======================
export async function listIssues(req, res) {
  let filter = { ...searchFilter(req.query.q, ['code', 'title', 'description']) };
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  if (req.query.priority) filter.priority = String(req.query.priority);
  filter = await scopeFilter(req, filter);
  ok(res, await SiteIssue.find(filter).sort({ createdAt: -1 }).limit(500).populate('project', 'name code').populate('responsible', 'name').populate('reportedBy', 'name').lean());
}

export async function createIssue(req, res) {
  const b = parseMultipart(schemas.issue, req.body);
  const pid = assertObjectId(b.project);
  await assertProjectAccess(req, pid);
  const code = await generateNumber('ISS-', { padding: 4 });
  const attachments = req.files?.length ? await storeUploads(req.files, { module: 'site_issues', project: pid, category: 'site_photo', uploadedBy: req.user._id }, { kind: 'document' }) : [];
  const i = await SiteIssue.create({ ...b, code, project: pid, responsible: b.responsible || undefined, reportedBy: req.user._id, attachments: attachments.map((a) => a._id), history: [{ by: req.user._id, action: 'reported' }] });
  await notifyUsers([i.responsible].filter((u) => u && String(u) !== String(req.user._id)), { type: 'assignment', title: `Site issue assigned: ${i.title}`, message: i.priority, link: `/site/issues`, priority: ['high', 'critical'].includes(i.priority) ? 'high' : 'normal' });
  await logActivity({ project: pid, type: 'issue', message: `Issue reported: ${i.title} (${i.priority})`, actor: req.user._id });
  await audit(req, { action: 'siteOps.issue_created', module: 'siteOps', entityType: 'SiteIssue', entityId: i._id, summary: `Issue ${code}: ${i.title}` });
  created(res, i);
}

export async function updateIssue(req, res) {
  const i = await SiteIssue.findById(assertObjectId(req.params.id));
  if (!i) throw notFound('Issue');
  await assertProjectAccess(req, i.project);
  const before = { status: i.status, priority: i.priority };
  const b = { ...req.body };
  if (b.responsible === '') b.responsible = undefined;
  if (['resolved', 'closed'].includes(b.status) && !b.resolution && !i.resolution) throw new AppError(422, 'Add resolution notes before resolving the issue');
  Object.assign(i, Object.fromEntries(Object.entries(b).filter(([, x]) => x !== undefined)));
  if (['resolved', 'closed'].includes(i.status) && !['resolved', 'closed'].includes(before.status)) { i.resolvedAt = new Date(); i.resolvedBy = req.user._id; }
  i.history.push({ by: req.user._id, action: 'updated', changes: { before, after: { status: i.status, priority: i.priority } } });
  await i.save();
  if (before.status !== i.status) await logActivity({ project: i.project, type: 'issue', message: `Issue ${i.code} ${i.status.replace('_', ' ')}`, actor: req.user._id });
  await audit(req, { action: 'siteOps.issue_updated', module: 'siteOps', entityType: 'SiteIssue', entityId: i._id, summary: `Updated issue ${i.code}`, changes: { before, after: { status: i.status } } });
  ok(res, i);
}

// ====================== Delays ======================
export async function listDelays(req, res) {
  let filter = {};
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.status) filter.status = String(req.query.status);
  filter = await scopeFilter(req, filter);
  ok(res, await DelayRecord.find(filter).sort({ createdAt: -1 }).limit(500).populate('project', 'name code').populate('stage', 'name').populate('recordedBy', 'name').lean());
}

export async function createDelay(req, res) {
  const pid = assertObjectId(req.body.project);
  await assertProjectAccess(req, pid);
  const code = await generateNumber('DLY-', { padding: 4 });
  const d = await DelayRecord.create({ ...req.body, code, project: pid, stage: req.body.stage || undefined, recordedBy: req.user._id });
  const project = await Project.findById(pid).select('manager name').lean();
  await notifyUsers([project.manager].filter((u) => String(u) !== String(req.user._id)), { type: 'delay', title: `Delay recorded: ${project.name}`, message: `${d.activity} · ${d.delayDays || 0} day(s)`, link: `/site/delays`, priority: 'high' });
  await logActivity({ project: pid, type: 'delay', message: `Delay recorded: ${d.activity} (${d.delayDays || 0} days, ${d.responsibleParty})`, actor: req.user._id });
  await audit(req, { action: 'siteOps.delay_recorded', module: 'siteOps', entityType: 'DelayRecord', entityId: d._id, summary: `Delay ${code}: ${d.activity}` });
  created(res, d);
}

export async function updateDelay(req, res) {
  const d = await DelayRecord.findById(assertObjectId(req.params.id));
  if (!d) throw notFound('Delay');
  await assertProjectAccess(req, d.project);
  const b = { ...req.body }; delete b.project;
  if (b.stage === '') b.stage = undefined;
  Object.assign(d, Object.fromEntries(Object.entries(b).filter(([, x]) => x !== undefined)));
  await d.save();
  await audit(req, { action: 'siteOps.delay_updated', module: 'siteOps', entityType: 'DelayRecord', entityId: d._id, summary: `Updated delay ${d.code} (${d.status})` });
  ok(res, d);
}

// ====================== Additional work / change requests ======================
export async function listAdditionalWork(req, res) {
  let filter = {};
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.status) filter.status = String(req.query.status);
  filter = await scopeFilter(req, filter);
  ok(res, await AdditionalWorkRequest.find(filter).sort({ createdAt: -1 }).limit(500).populate('project', 'name code').populate('invoice', 'number status').populate('createdBy', 'name').populate('history.by', 'name').lean());
}

export async function createAdditionalWork(req, res) {
  const pid = assertObjectId(req.body.project);
  await assertProjectAccess(req, pid);
  const code = await generateNumber('CR-', { padding: 4 });
  const est = req.body.estimatedCost ? toPaise(req.body.estimatedCost, { field: 'Estimated cost' }) : 0;
  const w = await AdditionalWorkRequest.create({ ...req.body, code, project: pid, estimatedCost: est, status: est > 0 ? 'estimated' : 'requested', createdBy: req.user._id, history: [{ by: req.user._id, action: 'requested' }] });
  await logActivity({ project: pid, type: 'change_request', message: `Change request ${code}: ${w.title}`, actor: req.user._id });
  await audit(req, { action: 'siteOps.change_request', module: 'siteOps', entityType: 'AdditionalWorkRequest', entityId: w._id, summary: `Change request ${code}: ${w.title}` });
  created(res, w);
}

/** Workflow: requested → estimated → customer approved/rejected → in progress → completed. Billable only after customer approval. */
export async function updateAdditionalWork(req, res) {
  const w = await AdditionalWorkRequest.findById(assertObjectId(req.params.id));
  if (!w) throw notFound('Change request');
  await assertProjectAccess(req, w.project);
  const b = req.body;
  if (w.invoice && b.action !== 'complete') throw new AppError(400, 'This change request has been invoiced and is locked');
  switch (b.action) {
    case 'estimate':
      if (!['requested', 'estimated', 'customer_rejected'].includes(w.status)) throw new AppError(400, 'Estimate can only be set before customer approval');
      w.estimatedCost = toPaise(b.estimatedCost, { field: 'Estimated cost' });
      w.status = 'estimated';
      break;
    case 'record_customer_decision':
      if (!hasPermission(req.user, 'siteOps:approve') && !hasPermission(req.user, 'projects:approve')) throw forbidden('Recording customer approval requires approval permission');
      if (w.status !== 'estimated') throw new AppError(400, 'Add an estimate before recording the customer decision');
      if (!b.approverName || !b.method) throw new AppError(422, 'Customer name and approval method are required');
      w.customerApproval = { approved: Boolean(b.approved), approverName: b.approverName, method: b.method, date: b.date || new Date(), note: b.note, recordedBy: req.user._id };
      w.status = b.approved ? 'customer_approved' : 'customer_rejected';
      break;
    case 'start':
      if (w.status !== 'customer_approved') throw new AppError(400, 'Work can only start after customer approval');
      w.status = 'in_progress';
      break;
    case 'complete':
      if (!['in_progress', 'customer_approved'].includes(w.status)) throw new AppError(400, 'Only approved work can be completed');
      w.status = 'completed'; w.completedAt = new Date();
      break;
    case 'cancel':
      if (['completed'].includes(w.status)) throw new AppError(400, 'Completed work cannot be cancelled');
      w.status = 'cancelled';
      break;
    default: break;
  }
  w.history.push({ by: req.user._id, action: b.action, note: b.note });
  await w.save();
  await logActivity({ project: w.project, type: 'change_request', message: `Change request ${w.code}: ${w.status.replace(/_/g, ' ')}`, actor: req.user._id });
  await audit(req, { action: `siteOps.change_request_${b.action}`, module: 'siteOps', entityType: 'AdditionalWorkRequest', entityId: w._id, summary: `${w.code} → ${w.status}` });
  ok(res, w);
}
