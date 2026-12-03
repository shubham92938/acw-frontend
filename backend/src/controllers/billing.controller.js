import { z } from 'zod';
import { ESTIMATE_CATEGORIES, ESTIMATE_SECTIONS, INVOICE_CATEGORIES } from '../constants/enums.js';
import {
  AdditionalWorkRequest, Customer, Estimate, Invoice, Material, MaterialSupply, Payment, Project, ProjectMaterialPlan, CreditNote,
} from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { assertProjectAccess, audit, generateNumber, getSettings, logActivity, prefixFor, scopeFilter } from '../services/core.js';
import { CATEGORY_TAX_KEY, recomputeInvoice } from '../services/finance.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, created, dateRangeFilter, ok, paginate, parsePagination, searchFilter, sendCsv } from '../utils/http.js';
import { computeDocument, toBasisPoints, toMilli, toPaise } from '../utils/money.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const num = z.union([z.string(), z.number()]);

const lineInput = z.object({
  description: z.string().trim().min(1, 'Line description is required').max(500),
  section: z.enum(ESTIMATE_SECTIONS).optional().nullable(),
  unit: opt(40),
  quantity: num,
  rate: num,
  discountPercent: num.optional().or(z.literal('')),
  taxPercent: num.optional().or(z.literal('')),
  material: objectId.optional().or(z.literal('')).nullable(),
  rateSource: z.enum(['catalogue', 'override', 'manual', 'supply', 'estimate']).optional(),
  reference: opt(120),
});

export const schemas = {
  estimate: z.object({
    title: z.string().trim().min(2, 'Title is required').max(200),
    category: z.enum(ESTIMATE_CATEGORIES).optional(),
    customer: objectId,
    project: objectId.optional().or(z.literal('')),
    validUntil: z.coerce.date().optional(),
    items: z.array(lineInput).min(1, 'Add at least one line').max(300),
    notes: opt(4000), terms: opt(6000),
  }),
  estimateRevise: z.object({ items: z.array(lineInput).min(1).max(300), validUntil: z.coerce.date().optional(), notes: opt(4000), terms: opt(6000), title: opt(200) }),
  estimateStatus: z.object({ status: z.enum(['sent', 'approved', 'rejected', 'expired']), note: opt(2000), sentVia: z.array(z.enum(['whatsapp', 'email', 'in_person', 'print'])).optional() }),
  estimateToInvoice: z.object({ sections: z.array(z.enum(ESTIMATE_SECTIONS)).min(1), category: z.enum(INVOICE_CATEGORIES), dueDate: z.coerce.date().optional() }),
  invoice: z.object({
    category: z.enum(INVOICE_CATEGORIES),
    customer: objectId,
    project: objectId.optional().or(z.literal('')),
    invoiceDate: z.coerce.date(),
    dueDate: z.coerce.date().optional(),
    items: z.array(lineInput).max(300).optional(),
    supplyIds: z.array(objectId).max(500).optional(),
    additionalWorkIds: z.array(objectId).max(50).optional(),
    billingPeriod: z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() }).optional(),
    instalments: z.array(z.object({ label: z.string().trim().max(80), percent: num })).max(10).optional(),
    notes: opt(4000), terms: opt(6000),
  }),
  cancel: z.object({ reason: z.string().trim().min(5, 'Please give a reason for cancellation').max(1000) }),
  creditNote: z.object({ amount: num, reason: z.string().trim().min(5).max(2000), date: z.coerce.date().optional() }),
  acknowledge: z.object({ acknowledgedByName: z.string().trim().min(2).max(160), method: z.enum(['in_person', 'whatsapp', 'email', 'phone', 'signed_copy', 'other']), note: opt(1000) }),
};

async function assertCustomerProject(customerId, projectId, req) {
  const customer = await Customer.findById(customerId).lean();
  if (!customer || customer.status === 'archived') throw notFound('Customer');
  let project = null;
  if (projectId) {
    await assertProjectAccess(req, projectId);
    project = await Project.findById(projectId).lean();
    if (!project) throw notFound('Project');
    if (String(project.customer) !== String(customerId)) throw new AppError(400, 'The selected project belongs to a different customer');
  }
  return { customer, project };
}

const custSnapshot = (c) => ({ name: c.name, code: c.code, phone: c.phone, email: c.email, gstin: c.gstin, address: [c.address?.line1, c.address?.city, c.address?.state, c.address?.pincode].filter(Boolean).join(', ') });

/** Builds snapshot lines. Catalogue-linked lines capture the catalogue rate at this moment. */
async function buildLines(items, { defaultTaxBp = 0 } = {}) {
  const matIds = items.map((i) => i.material).filter(Boolean);
  const mats = matIds.length ? await Material.find({ _id: { $in: matIds } }).lean() : [];
  const prepared = items.map((i) => {
    const m = i.material ? mats.find((x) => String(x._id) === String(i.material)) : null;
    if (i.material && !m) throw new AppError(404, 'Material not found');
    const ratePaise = toPaise(i.rate, { field: `Rate for “${i.description}”` });
    return {
      description: i.description,
      section: i.section || null,
      unit: i.unit || m?.unit || '',
      qtyMilli: toMilli(i.quantity, { field: `Quantity for “${i.description}”`, allowNegative: false }),
      ratePaise,
      discountBp: toBasisPoints(i.discountPercent, { field: 'Discount' }),
      taxBp: i.taxPercent === undefined || i.taxPercent === '' ? defaultTaxBp : toBasisPoints(i.taxPercent, { field: 'Tax', max: 5000 }),
      material: m?._id,
      catalogueRate: m?.currentRate,
      rateSource: m ? (ratePaise === m.currentRate ? 'catalogue' : 'override') : (i.rateSource || 'manual'),
      reference: i.reference,
    };
  });
  return computeDocument(prepared);
}

// ====================== Estimates ======================
export async function listEstimates(req, res) {
  let filter = { ...searchFilter(req.query.q, ['number', 'title', 'customerSnapshot.name']) };
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.customer) filter.customer = assertObjectId(req.query.customer);
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  const scope = await scopeFilter(req, {});
  if (scope.project) filter.$or = [{ project: scope.project }, { createdBy: req.user._id }];
  const pg = parsePagination(req.query);
  const { items, meta } = await paginate(Estimate, filter, pg, { sort: { createdAt: -1 }, populate: [{ path: 'project', select: 'name code' }, { path: 'createdBy', select: 'name' }] });
  ok(res, items.map((e) => {
    const v = e.versions.find((x) => x.version === e.currentVersion) || e.versions.at(-1);
    return { ...e, versions: undefined, versionCount: e.versions.length, total: v?.totals?.grandTotal || 0, validUntil: v?.validUntil, issueDate: v?.issueDate };
  }), meta);
}

export async function getEstimate(req, res) {
  const e = await Estimate.findById(assertObjectId(req.params.id)).populate('customer', 'name code phone email address gstin').populate('project', 'name code siteAddress').populate('versions.createdBy', 'name').populate('approvedBy', 'name').populate('history.by', 'name').lean();
  if (!e) throw notFound('Estimate');
  if (e.project) await assertProjectAccess(req, e.project._id);
  ok(res, e);
}

export async function createEstimate(req, res) {
  const b = req.body;
  const { customer } = await assertCustomerProject(b.customer, b.project || null, req);
  const settings = await getSettings();
  const { lines, totals } = await buildLines(b.items, { defaultTaxBp: 0 });
  const number = await generateNumber(await prefixFor('estimate'));
  const validUntil = b.validUntil || new Date(Date.now() + (settings.estimateDefaults?.validityDays || 30) * 86400_000);
  const e = await Estimate.create({
    number, title: b.title, category: b.category || 'combined', customer: customer._id, project: b.project || undefined,
    customerSnapshot: custSnapshot(customer), status: 'draft', currentVersion: 1,
    versions: [{ version: 1, items: lines, totals, validUntil, notes: b.notes, terms: b.terms || settings.estimateDefaults?.terms, createdBy: req.user._id }],
    history: [{ by: req.user._id, action: 'created' }], createdBy: req.user._id,
  });
  if (e.project) await logActivity({ project: e.project, type: 'estimate', message: `Estimate ${number} created`, actor: req.user._id, entityType: 'Estimate', entityId: e._id });
  await audit(req, { action: 'estimates.created', module: 'estimates', entityType: 'Estimate', entityId: e._id, summary: `Created estimate ${number} for ${customer.name}` });
  created(res, e);
}

/** Editing a draft replaces its current version; editing a sent/approved estimate creates a new version. */
export async function reviseEstimate(req, res) {
  const e = await Estimate.findById(assertObjectId(req.params.id));
  if (!e) throw notFound('Estimate');
  if (e.project) await assertProjectAccess(req, e.project);
  if (['superseded'].includes(e.status)) throw new AppError(400, 'This estimate has been superseded');
  const { lines, totals } = await buildLines(req.body.items);
  const cur = e.versions.find((v) => v.version === e.currentVersion);
  if (e.status === 'draft' && cur.status === 'draft') {
    cur.items = lines; cur.totals = totals;
    if (req.body.validUntil) cur.validUntil = req.body.validUntil;
    if (req.body.notes !== undefined) cur.notes = req.body.notes;
    if (req.body.terms !== undefined) cur.terms = req.body.terms;
    e.history.push({ by: req.user._id, action: 'draft_updated' });
  } else {
    cur.status = 'superseded';
    const version = e.currentVersion + 1;
    e.versions.push({ version, items: lines, totals, validUntil: req.body.validUntil || cur.validUntil, notes: req.body.notes ?? cur.notes, terms: req.body.terms ?? cur.terms, createdBy: req.user._id });
    e.currentVersion = version;
    e.status = 'draft';
    e.approvedVersion = undefined;
    e.history.push({ by: req.user._id, action: 'revised', note: `Version ${version} created` });
  }
  if (req.body.title) e.title = req.body.title;
  await e.save();
  await audit(req, { action: 'estimates.revised', module: 'estimates', entityType: 'Estimate', entityId: e._id, summary: `Revised ${e.number} (v${e.currentVersion})` });
  ok(res, e);
}

export async function setEstimateStatus(req, res) {
  const e = await Estimate.findById(assertObjectId(req.params.id));
  if (!e) throw notFound('Estimate');
  if (e.project) await assertProjectAccess(req, e.project);
  const { status, note, sentVia } = req.body;
  const flow = { draft: ['sent', 'approved'], sent: ['approved', 'rejected', 'expired'], rejected: [], approved: [], expired: [], superseded: [] };
  if (!flow[e.status]?.includes(status)) throw new AppError(400, `Cannot mark a ${e.status} estimate as ${status}`, undefined, 'INVALID_TRANSITION');
  if (status === 'approved' && !req.user.permissions.includes('*') && !req.user.permissions.includes('estimates:approve')) throw new AppError(403, 'Recording estimate approval requires approval permission');
  const cur = e.versions.find((v) => v.version === e.currentVersion);
  e.status = status;
  cur.status = status;
  if (status === 'sent') { cur.sentAt = new Date(); cur.sentVia = sentVia || []; }
  if (['approved', 'rejected'].includes(status)) cur.customerResponse = { status: status === 'approved' ? 'accepted' : 'rejected', note, at: new Date(), recordedBy: req.user._id };
  if (status === 'approved') { e.approvedVersion = e.currentVersion; e.approvedAt = new Date(); e.approvedBy = req.user._id; }
  e.history.push({ by: req.user._id, action: `status_${status}`, note });
  await e.save();
  if (e.project) await logActivity({ project: e.project, type: 'estimate', message: `Estimate ${e.number} v${e.currentVersion} ${status}`, actor: req.user._id });
  await audit(req, { action: `estimates.${status}`, module: 'estimates', entityType: 'Estimate', entityId: e._id, summary: `${e.number} marked ${status}` });
  ok(res, e);
}

export async function duplicateEstimate(req, res) {
  const src = await Estimate.findById(assertObjectId(req.params.id)).lean();
  if (!src) throw notFound('Estimate');
  const v = src.versions.find((x) => x.version === src.currentVersion);
  const number = await generateNumber(await prefixFor('estimate'));
  const e = await Estimate.create({
    number, title: `${src.title} (copy)`, category: src.category, customer: src.customer, project: src.project, customerSnapshot: src.customerSnapshot,
    status: 'draft', currentVersion: 1, duplicatedFrom: src._id,
    versions: [{ version: 1, items: v.items.map(({ _id, ...l }) => l), totals: v.totals, validUntil: new Date(Date.now() + 30 * 86400_000), notes: v.notes, terms: v.terms, createdBy: req.user._id }],
    history: [{ by: req.user._id, action: 'duplicated', note: `From ${src.number}` }], createdBy: req.user._id,
  });
  await audit(req, { action: 'estimates.duplicated', module: 'estimates', entityType: 'Estimate', entityId: e._id, summary: `Duplicated ${src.number} as ${number}` });
  created(res, e);
}

/** Converts the approved estimate's material lines into the project material plan (rates locked from the estimate). */
export async function estimateToMaterialPlan(req, res) {
  const e = await Estimate.findById(assertObjectId(req.params.id)).lean();
  if (!e) throw notFound('Estimate');
  if (e.status !== 'approved') throw new AppError(400, 'Only approved estimates can be converted');
  if (!e.project) throw new AppError(400, 'Link the estimate to a project first');
  await assertProjectAccess(req, e.project);
  const v = e.versions.find((x) => x.version === e.approvedVersion);
  const matLines = v.items.filter((l) => l.material);
  if (!matLines.length) throw new AppError(400, 'This estimate has no catalogue material lines');
  const result = await withTransaction(async (session) => {
    let added = 0; let skipped = 0;
    for (const l of matLines) {
      if (await ProjectMaterialPlan.exists({ project: e.project, material: l.material, status: 'active' }).session(session)) { skipped++; continue; }
      const m = await Material.findById(l.material).session(session).lean();
      await ProjectMaterialPlan.create([{
        project: e.project, material: l.material, materialSnapshot: { code: m?.code, name: m?.name || l.description, category: m?.category, brand: m?.brand, grade: m?.grade, unit: l.unit || m?.unit },
        plannedQtyMilli: l.qtyMilli, projectRate: l.rate, catalogueRateAtPlanning: l.catalogueRate, rateSource: 'estimate', estimate: e._id,
        createdBy: req.user._id, history: [{ by: req.user._id, action: 'added', note: `From estimate ${e.number}` }],
      }], { session });
      added++;
    }
    await Estimate.updateOne({ _id: e._id }, { $push: { conversions: { type: 'material_plan', by: req.user._id, ref: e.project, note: `${added} added, ${skipped} skipped` } } }, { session });
    return { added, skipped };
  });
  await audit(req, { action: 'estimates.to_material_plan', module: 'estimates', entityType: 'Estimate', entityId: e._id, summary: `Converted ${e.number} to material plan (${result.added} lines)` });
  ok(res, result);
}

export async function estimateToInvoice(req, res) {
  const e = await Estimate.findById(assertObjectId(req.params.id)).lean();
  if (!e) throw notFound('Estimate');
  if (e.status !== 'approved') throw new AppError(400, 'Only approved estimates can be converted to invoices');
  const v = e.versions.find((x) => x.version === e.approvedVersion);
  const items = v.items.filter((l) => req.body.sections.includes(l.section));
  if (!items.length) throw new AppError(400, 'No lines in the selected sections');
  const inv = await createDraftInvoice(req, {
    category: req.body.category, customer: e.customer, project: e.project, invoiceDate: new Date(), dueDate: req.body.dueDate, estimate: e._id,
    snapshotLines: items.map(({ _id, ...l }) => ({ ...l, rateSource: 'estimate' })),
  });
  await Estimate.updateOne({ _id: e._id }, { $push: { conversions: { type: 'invoice', by: req.user._id, ref: inv._id } } });
  created(res, inv);
}

// ====================== Invoices ======================
async function createDraftInvoice(req, { category, customer: customerId, project: projectId, invoiceDate, dueDate, items = [], supplyIds = [], additionalWorkIds = [], snapshotLines, estimate, billingPeriod, instalments, notes, terms }) {
  const { customer, project } = await assertCustomerProject(customerId, projectId || null, req);
  const settings = await getSettings();
  const defaultTaxBp = settings.tax?.gstEnabled === false ? 0 : (settings.tax?.[CATEGORY_TAX_KEY[category]] ?? 0);
  let computed;
  const extra = [];
  if (supplyIds.length) {
    if (category !== 'material') throw new AppError(400, 'Supply records can only be billed on material invoices');
    if (!project) throw new AppError(400, 'Select the project the materials were supplied to');
    const supplies = await MaterialSupply.find({ _id: { $in: supplyIds }, project: project._id }).lean();
    if (supplies.length !== supplyIds.length) throw new AppError(400, 'Some supply records do not belong to this project');
    const billed = supplies.find((s) => s.billingStatus !== 'unbilled');
    if (billed) throw new AppError(409, `Supply ${billed.code} is already ${billed.billingStatus.replace('_', ' ')}`, undefined, 'ALREADY_BILLED');
    for (const s of supplies) {
      extra.push({
        description: `${s.materialSnapshot.name}${s.materialSnapshot.brand ? ` (${s.materialSnapshot.brand})` : ''} — ${s.type === 'return' ? 'Return' : s.type === 'correction' ? 'Correction' : 'Supplied'} ${new Date(s.supplyDate).toLocaleDateString('en-IN')}`,
        unit: s.materialSnapshot.unit, qtyMilli: s.qtyMilli, allowNegativeQty: true, ratePaise: s.rate, discountBp: 0, taxBp: defaultTaxBp,
        material: s.material, rateSource: 'supply', supply: s._id, reference: s.challanNumber ? `Challan ${s.challanNumber}` : s.code,
      });
      if (s.transportCharge > 0) extra.push({ description: `Transport — ${s.code}`, unit: 'trip', qtyMilli: 1000, ratePaise: s.transportCharge, discountBp: 0, taxBp: defaultTaxBp, rateSource: 'supply', reference: s.code });
    }
  }
  if (additionalWorkIds.length) {
    if (category !== 'additional') throw new AppError(400, 'Additional work can only be billed on additional-work invoices');
    const works = await AdditionalWorkRequest.find({ _id: { $in: additionalWorkIds }, project: project?._id }).lean();
    if (works.length !== additionalWorkIds.length) throw new AppError(400, 'Some additional work items do not belong to this project');
    for (const w of works) {
      if (!['customer_approved', 'in_progress', 'completed'].includes(w.status)) throw new AppError(400, `${w.code} has not been approved by the customer and cannot be billed`, undefined, 'NOT_APPROVED');
      if (w.invoice) throw new AppError(409, `${w.code} is already invoiced`, undefined, 'ALREADY_BILLED');
      extra.push({ description: `${w.title} (${w.code})`, unit: 'lump_sum', qtyMilli: 1000, ratePaise: w.estimatedCost, discountBp: 0, taxBp: defaultTaxBp, rateSource: 'manual', additionalWork: w._id, reference: w.code });
    }
  }
  if (snapshotLines) {
    computed = computeDocument(snapshotLines.map((l) => ({ ...l, ratePaise: l.rate, qtyMilli: l.qtyMilli, discountBp: l.discountBp, taxBp: l.taxBp, rate: undefined })));
  } else {
    const manual = items.length ? (await buildLines(items, { defaultTaxBp })).lines.map((l) => ({ ...l, ratePaise: l.rate })) : [];
    const all = [...extra, ...manual.map(({ rate, gross, discount, taxable, tax, total, ...l }) => l)];
    if (!all.length) throw new AppError(422, 'Add at least one line item');
    computed = computeDocument(all);
  }
  const date = invoiceDate || new Date();
  const due = dueDate || new Date(new Date(date).getTime() + (settings.invoiceDefaults?.dueDays ?? 15) * 86400_000);
  if (new Date(due) < new Date(new Date(date).toDateString())) throw new AppError(422, 'Due date cannot be before the invoice date');
  const draftRef = await generateNumber('DRAFT-', { padding: 4 });
  const inv = await Invoice.create({
    draftRef, category, customer: customer._id, project: project?._id, estimate, invoiceDate: date, dueDate: due,
    items: computed.lines, totals: computed.totals, outstanding: computed.totals.grandTotal, status: 'draft',
    customerSnapshot: custSnapshot(customer), projectSnapshot: project ? { name: project.name, code: project.code, siteAddress: project.siteAddress } : undefined,
    billingPeriod, instalments: instalments?.map((i) => ({ label: i.label, percent: Number(i.percent), amount: Math.round((computed.totals.grandTotal * Number(i.percent)) / 100) })),
    notes, terms: terms || settings.invoiceDefaults?.terms, createdBy: req.user._id, history: [{ by: req.user._id, action: 'draft_created' }],
  });
  await audit(req, { action: 'invoices.draft_created', module: 'invoices', entityType: 'Invoice', entityId: inv._id, summary: `Created ${category} invoice draft ${draftRef} for ${customer.name}` });
  return inv;
}

export async function listInvoices(req, res) {
  let filter = { ...searchFilter(req.query.q, ['number', 'draftRef', 'customerSnapshot.name', 'projectSnapshot.name']), ...dateRangeFilter('invoiceDate', req.query.from, req.query.to) };
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.customer) filter.customer = assertObjectId(req.query.customer);
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  const scope = await scopeFilter(req, {});
  if (scope.project) filter.project = filter.project ? filter.project : scope.project;
  if (req.query.format === 'csv') {
    const rows = await Invoice.find(filter).sort({ invoiceDate: -1 }).limit(10000).lean();
    return sendCsv(res, 'acw-invoices.csv', rows, [
      { label: 'Invoice', value: (r) => r.number || r.draftRef }, { label: 'Category', value: 'category' }, { label: 'Date', value: 'invoiceDate' }, { label: 'Due', value: 'dueDate' },
      { label: 'Customer', value: (r) => r.customerSnapshot?.name }, { label: 'Project', value: (r) => r.projectSnapshot?.name }, { label: 'Taxable (INR)', value: (r) => (r.totals.taxableTotal / 100).toFixed(2) },
      { label: 'Tax (INR)', value: (r) => (r.totals.taxTotal / 100).toFixed(2) }, { label: 'Total (INR)', value: (r) => (r.totals.grandTotal / 100).toFixed(2) }, { label: 'Paid (INR)', value: (r) => (r.amountPaid / 100).toFixed(2) },
      { label: 'Credited (INR)', value: (r) => (r.creditedAmount / 100).toFixed(2) }, { label: 'Outstanding (INR)', value: (r) => (r.outstanding / 100).toFixed(2) }, { label: 'Status', value: 'status' },
    ]);
  }
  const pg = parsePagination(req.query);
  const { items, meta } = await paginate(Invoice, filter, pg, { sort: { createdAt: -1 }, select: '-items -history -companySnapshot' });
  const base = scope.project ? { project: scope.project } : {};
  const [summary] = await Invoice.aggregate([{ $match: { ...base, status: { $nin: ['draft', 'cancelled'] } } }, { $group: { _id: null, billed: { $sum: '$totals.grandTotal' }, outstanding: { $sum: '$outstanding' }, paid: { $sum: '$amountPaid' }, overdue: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, '$outstanding', 0] } } } }]);
  const counts = await Invoice.aggregate([{ $match: base }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  ok(res, items, { ...meta, summary: summary || { billed: 0, outstanding: 0, paid: 0, overdue: 0 }, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}

export async function getInvoice(req, res) {
  const inv = await Invoice.findById(assertObjectId(req.params.id)).populate('customer', 'name code phone email').populate('project', 'name code').populate('createdBy', 'name').populate('issuedBy', 'name').populate('history.by', 'name').populate('estimate', 'number').lean();
  if (!inv) throw notFound('Invoice');
  if (inv.project) await assertProjectAccess(req, inv.project._id);
  const [payments, creditNotes] = await Promise.all([
    Payment.find({ 'allocations.invoice': inv._id, status: 'recorded' }).select('receiptNumber date method amount allocations reference').lean(),
    CreditNote.find({ invoice: inv._id }).populate('createdBy', 'name').lean(),
  ]);
  ok(res, {
    ...inv,
    payments: payments.map((p) => ({ _id: p._id, receiptNumber: p.receiptNumber, date: p.date, method: p.method, reference: p.reference, amount: p.allocations.filter((a) => String(a.invoice) === String(inv._id)).reduce((s, a) => s + a.amount, 0) })),
    creditNotes,
  });
}

export async function createInvoice(req, res) {
  const inv = await createDraftInvoice(req, { ...req.body, project: req.body.project || null });
  created(res, inv);
}

export async function updateDraftInvoice(req, res) {
  const inv = await Invoice.findById(assertObjectId(req.params.id));
  if (!inv) throw notFound('Invoice');
  if (inv.status !== 'draft') throw new AppError(400, 'Issued invoices are immutable. Use a credit note or cancel the invoice.', undefined, 'IMMUTABLE');
  if (inv.project) await assertProjectAccess(req, inv.project);
  const b = req.body;
  const settings = await getSettings();
  const defaultTaxBp = settings.tax?.gstEnabled === false ? 0 : (settings.tax?.[CATEGORY_TAX_KEY[inv.category]] ?? 0);
  // keep system-generated lines (supply / additional work) and replace manual lines
  const systemLines = inv.items.filter((l) => l.supply || l.additionalWork || (l.rateSource === 'supply'));
  const manual = b.items?.length ? (await buildLines(b.items, { defaultTaxBp })).lines : [];
  const all = [...systemLines.map((l) => ({ ...l.toObject(), ratePaise: l.rate, allowNegativeQty: true })), ...manual.map((l) => ({ ...l, ratePaise: l.rate }))]
    .map(({ rate, gross, discount, taxable, tax, total, _id, ...l }) => l);
  if (!all.length) throw new AppError(422, 'Add at least one line item');
  const computed = computeDocument(all);
  inv.items = computed.lines;
  inv.totals = computed.totals;
  inv.outstanding = computed.totals.grandTotal;
  if (b.invoiceDate) inv.invoiceDate = b.invoiceDate;
  if (b.dueDate) inv.dueDate = b.dueDate;
  if (b.notes !== undefined) inv.notes = b.notes;
  if (b.terms !== undefined) inv.terms = b.terms;
  if (b.billingPeriod) inv.billingPeriod = b.billingPeriod;
  inv.history.push({ by: req.user._id, action: 'draft_updated' });
  await inv.save();
  await audit(req, { action: 'invoices.draft_updated', module: 'invoices', entityType: 'Invoice', entityId: inv._id, summary: `Updated draft ${inv.draftRef}` });
  ok(res, inv);
}

export async function deleteDraftInvoice(req, res) {
  const inv = await Invoice.findById(assertObjectId(req.params.id));
  if (!inv) throw notFound('Invoice');
  if (inv.status !== 'draft') throw new AppError(400, 'Only drafts can be deleted. Cancel issued invoices instead.');
  await inv.deleteOne();
  await audit(req, { action: 'invoices.draft_deleted', module: 'invoices', entityType: 'Invoice', entityId: inv._id, summary: `Deleted draft ${inv.draftRef}` });
  ok(res, { deleted: true });
}

/** Issues a draft: assigns the sequential number, snapshots company details and locks the invoice. */
export async function issueInvoice(req, res) {
  const id = assertObjectId(req.params.id);
  const settings = await getSettings();
  const inv = await withTransaction(async (session) => {
    const doc = await Invoice.findById(id).session(session);
    if (!doc) throw notFound('Invoice');
    if (doc.status !== 'draft') throw new AppError(400, 'Invoice is already issued', undefined, 'ALREADY_ISSUED');
    if (doc.totals.grandTotal <= 0) throw new AppError(422, 'Invoice total must be greater than zero');
    const supplyIds = doc.items.filter((l) => l.supply).map((l) => l.supply);
    if (supplyIds.length) {
      const r = await MaterialSupply.updateMany({ _id: { $in: supplyIds }, billingStatus: 'unbilled' }, { $set: { billingStatus: 'invoiced', invoice: doc._id } }, { session });
      if ((r.modifiedCount ?? r.nModified) !== new Set(supplyIds.map(String)).size) throw new AppError(409, 'Some supply records were billed on another invoice in the meantime. Refresh the draft.', undefined, 'ALREADY_BILLED');
    }
    const workIds = doc.items.filter((l) => l.additionalWork).map((l) => l.additionalWork);
    if (workIds.length) {
      const r = await AdditionalWorkRequest.updateMany({ _id: { $in: workIds }, invoice: null }, { $set: { invoice: doc._id } }, { session });
      if ((r.modifiedCount ?? r.nModified) !== workIds.length) throw new AppError(409, 'Some additional work has already been invoiced', undefined, 'ALREADY_BILLED');
    }
    const prefix = settings.numbering?.invoice?.[doc.category] || `${doc.category.toUpperCase().slice(0, 3)}-INV-`;
    doc.number = await generateNumber(prefix, { session, date: doc.invoiceDate });
    doc.status = 'issued';
    doc.issuedAt = new Date();
    doc.issuedBy = req.user._id;
    doc.companySnapshot = { ...settings.company, bank: settings.bank, tax: settings.tax, pdfFooter: settings.documents?.pdfFooter };
    recomputeInvoice(doc);
    doc.history.push({ by: req.user._id, action: 'issued', note: doc.number });
    await doc.save({ session });
    return doc;
  });
  if (inv.project) await logActivity({ project: inv.project, type: 'invoice', message: `Invoice ${inv.number} issued`, actor: req.user._id, entityType: 'Invoice', entityId: inv._id });
  await audit(req, { action: 'invoices.issued', module: 'invoices', entityType: 'Invoice', entityId: inv._id, summary: `Issued ${inv.number} for ${inv.customerSnapshot.name}`, changes: { grandTotal: inv.totals.grandTotal } });
  ok(res, inv);
}

export async function cancelInvoice(req, res) {
  const id = assertObjectId(req.params.id);
  const inv = await withTransaction(async (session) => {
    const doc = await Invoice.findById(id).session(session);
    if (!doc) throw notFound('Invoice');
    if (doc.status === 'draft') throw new AppError(400, 'Delete drafts instead of cancelling them');
    if (doc.status === 'cancelled') throw new AppError(400, 'Invoice is already cancelled');
    if (doc.amountPaid > 0) throw new AppError(409, 'This invoice has payments allocated. Reverse the allocations or issue a credit note instead.', undefined, 'HAS_PAYMENTS');
    if (doc.creditedAmount > 0) throw new AppError(409, 'This invoice has credit notes. It cannot be cancelled.', undefined, 'HAS_CREDIT_NOTES');
    await MaterialSupply.updateMany({ invoice: doc._id }, { $set: { billingStatus: 'unbilled' }, $unset: { invoice: 1 } }, { session });
    await AdditionalWorkRequest.updateMany({ invoice: doc._id }, { $unset: { invoice: 1 } }, { session });
    doc.status = 'cancelled';
    doc.outstanding = 0;
    doc.cancelledAt = new Date();
    doc.cancelledBy = req.user._id;
    doc.cancellationReason = req.body.reason;
    doc.history.push({ by: req.user._id, action: 'cancelled', note: req.body.reason });
    await doc.save({ session });
    return doc;
  });
  await audit(req, { action: 'invoices.cancelled', module: 'invoices', entityType: 'Invoice', entityId: inv._id, summary: `Cancelled ${inv.number}: ${req.body.reason}` });
  ok(res, inv);
}

export async function createCreditNote(req, res) {
  const id = assertObjectId(req.params.id);
  const amount = toPaise(req.body.amount, { field: 'Credit amount' });
  if (amount <= 0) throw new AppError(422, 'Credit amount must be greater than zero');
  const result = await withTransaction(async (session) => {
    const inv = await Invoice.findById(id).session(session);
    if (!inv) throw notFound('Invoice');
    if (!['issued', 'partially_paid', 'overdue'].includes(inv.status)) throw new AppError(400, `Credit notes can only be issued against unpaid issued invoices (current: ${inv.status.replace('_', ' ')})`);
    if (amount > inv.outstanding) throw new AppError(422, 'Credit amount cannot exceed the outstanding balance', { outstanding: inv.outstanding });
    const number = await generateNumber(await prefixFor('creditNote'), { session });
    const [cn] = await CreditNote.create([{ number, invoice: inv._id, invoiceNumber: inv.number, customer: inv.customer, project: inv.project, date: req.body.date || new Date(), amount, reason: req.body.reason, createdBy: req.user._id }], { session });
    inv.creditedAmount += amount;
    recomputeInvoice(inv);
    inv.history.push({ by: req.user._id, action: 'credit_note', note: `${number}: ${req.body.reason}`, changes: { amount } });
    await inv.save({ session });
    return { cn, inv };
  });
  await audit(req, { action: 'invoices.credit_note', module: 'invoices', entityType: 'CreditNote', entityId: result.cn._id, summary: `Credit note ${result.cn.number} on ${result.inv.number}`, changes: { amount } });
  created(res, result);
}

export async function acknowledgeInvoice(req, res) {
  const inv = await Invoice.findById(assertObjectId(req.params.id));
  if (!inv) throw notFound('Invoice');
  if (inv.status === 'draft' || inv.status === 'cancelled') throw new AppError(400, 'Only issued invoices can be acknowledged');
  inv.acknowledgement = { acknowledged: true, at: new Date(), ...req.body, recordedBy: req.user._id };
  inv.history.push({ by: req.user._id, action: 'acknowledged', note: `${req.body.acknowledgedByName} via ${req.body.method}` });
  await inv.save();
  await audit(req, { action: 'invoices.acknowledged', module: 'invoices', entityType: 'Invoice', entityId: inv._id, summary: `Recorded customer acknowledgement of ${inv.number}` });
  ok(res, inv);
}

export async function unbilledSupplies(req, res) {
  const pid = assertObjectId(req.query.project);
  await assertProjectAccess(req, pid);
  ok(res, await MaterialSupply.find({ project: pid, billingStatus: 'unbilled' }).sort({ supplyDate: 1 }).lean());
}

export async function billableAdditionalWork(req, res) {
  const pid = assertObjectId(req.query.project);
  await assertProjectAccess(req, pid);
  ok(res, await AdditionalWorkRequest.find({ project: pid, status: { $in: ['customer_approved', 'in_progress', 'completed'] }, invoice: null }).lean());
}
