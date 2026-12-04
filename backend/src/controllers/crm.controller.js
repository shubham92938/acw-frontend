import { z } from 'zod';
import mongoose from 'mongoose';
import { CUSTOMER_SOURCES, CUSTOMER_STATUSES, ENQUIRY_STATUSES, ENQUIRY_SOURCES, PROJECT_TYPES } from '../constants/enums.js';
import { hasPermission } from '../constants/permissions.js';
import { CommunicationLog, Customer, Enquiry, Estimate, FileMetadata, Invoice, Payment, Project, User } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { audit, generateNumber, logActivity, notifyUsers, prefixFor, scopeFilter, getProjectScope } from '../services/core.js';
import { normalizePhone } from './public.controller.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, created, dateRangeFilter, ok, paginate, parsePagination, parseSort, searchFilter, sendCsv, escapeRegex } from '../utils/http.js';
import { toPaise } from '../utils/money.js';
import { DEFAULT_STAGES } from '../constants/enums.js';
import { ProjectStage } from '../models/index.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const phone = z.string().trim().min(10, 'Enter a valid phone number').max(20).regex(/^[+\d\s()-]+$/, 'Enter a valid phone number');

const customerBody = z.object({
  name: z.string().trim().min(2, 'Customer name is required').max(160),
  phone,
  alternatePhone: opt(20),
  email: z.string().trim().toLowerCase().email().max(200).optional().or(z.literal('')),
  address: z.object({ line1: opt(300), city: opt(100), state: opt(100), pincode: z.string().trim().regex(/^\d{6}$/, 'PIN code must be 6 digits').optional().or(z.literal('')) }).partial().optional(),
  gstin: z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, 'GSTIN must be 15 characters').optional().or(z.literal('')),
  notes: opt(4000),
  source: z.enum(CUSTOMER_SOURCES).optional(),
  status: z.enum(CUSTOMER_STATUSES).optional(),
  assignedManager: objectId.optional().or(z.literal('')),
  openingBalance: z.union([z.string(), z.number()]).optional(),
  openingBalanceDate: z.coerce.date().optional(),
  confirmDuplicate: z.boolean().optional(),
});

export const schemas = {
  customer: customerBody,
  customerUpdate: customerBody.partial(),
  enquiryUpdate: z.object({
    status: z.enum(ENQUIRY_STATUSES).optional(),
    assignedTo: objectId.optional().or(z.literal('')).or(z.null()),
  }),
  enquiryNote: z.object({ text: z.string().trim().min(1).max(2000) }),
  enquiryManual: z.object({
    name: z.string().trim().min(2).max(160), phone, email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
    service: opt(120), projectType: opt(120), location: opt(300), plotSize: opt(120), budgetRange: opt(120), description: opt(5000),
    source: z.enum(ENQUIRY_SOURCES).optional(), assignedTo: objectId.optional().or(z.literal('')),
  }),
  convert: z.object({
    existingCustomerId: objectId.optional(),
    confirmDuplicate: z.boolean().optional(),
    customer: customerBody.partial().optional(),
    createProject: z.boolean().optional(),
    project: z.object({ name: z.string().trim().min(2).max(200), projectType: z.enum(PROJECT_TYPES).optional(), siteAddress: opt(400), city: opt(120), manager: objectId.optional().or(z.literal('')) }).optional(),
  }),
};

// ---------------- Duplicate detection ----------------
export async function findDuplicates({ phone: ph, email, excludeId }) {
  const or = [];
  const pn = normalizePhone(ph);
  if (pn.length === 10) or.push({ phoneNormalized: pn });
  if (email) or.push({ email: String(email).toLowerCase() });
  if (!or.length) return [];
  const filter = { $or: or };
  if (excludeId) filter._id = { $ne: excludeId };
  return Customer.find(filter).select('code name phone email status').limit(5).lean();
}

export async function checkDuplicates(req, res) {
  ok(res, await findDuplicates({ phone: req.query.phone, email: req.query.email, excludeId: req.query.excludeId && assertObjectId(req.query.excludeId) }));
}

// ---------------- Enquiries ----------------
export async function listEnquiries(req, res) {
  const filter = {
    ...searchFilter(req.query.q, ['reference', 'name', 'phone', 'email', 'service', 'location']),
    ...dateRangeFilter('submittedAt', req.query.from, req.query.to),
  };
  if (req.query.status) filter.status = String(req.query.status);
  else filter.status = { $ne: 'spam' };
  if (req.query.source) filter.source = String(req.query.source);
  if (req.query.assignedTo) filter.assignedTo = assertObjectId(req.query.assignedTo);
  if (req.query.format === 'csv') {
    const rows = await Enquiry.find(filter).sort({ submittedAt: -1 }).limit(5000).lean();
    return sendCsv(res, 'acw-enquiries.csv', rows, [
      { label: 'Reference', value: 'reference' }, { label: 'Submitted', value: 'submittedAt' }, { label: 'Name', value: 'name' },
      { label: 'Phone', value: 'phone' }, { label: 'Email', value: 'email' }, { label: 'Service', value: 'service' },
      { label: 'Location', value: 'location' }, { label: 'Budget', value: 'budgetRange' }, { label: 'Status', value: 'status' }, { label: 'Source', value: 'source' },
    ]);
  }
  const pg = parsePagination(req.query);
  const { items, meta } = await paginate(Enquiry, filter, pg, { sort: { submittedAt: -1 }, populate: { path: 'assignedTo', select: 'name' } });
  const counts = await Enquiry.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  ok(res, items, { ...meta, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}

export async function getEnquiry(req, res) {
  const e = await Enquiry.findById(assertObjectId(req.params.id))
    .populate('assignedTo', 'name email').populate('notes.by', 'name').populate('customer', 'code name').populate('project', 'code name')
    .populate('attachments', 'originalName mimeType size').lean();
  if (!e) throw notFound('Enquiry');
  const duplicates = e.customer ? [] : await findDuplicates({ phone: e.phone, email: e.email });
  ok(res, { ...e, duplicates });
}

export async function createEnquiry(req, res) {
  const d = req.body;
  const reference = await generateNumber(await prefixFor('enquiry'), { padding: 4 });
  const e = await Enquiry.create({ ...d, email: d.email || undefined, assignedTo: d.assignedTo || undefined, reference, phoneNormalized: normalizePhone(d.phone), source: d.source || 'phone', createdBy: req.user._id });
  await audit(req, { action: 'enquiries.created', module: 'enquiries', entityType: 'Enquiry', entityId: e._id, summary: `Recorded enquiry ${reference} from ${e.name}` });
  if (e.assignedTo) await notifyUsers([e.assignedTo], { type: 'assignment', title: `Enquiry ${reference} assigned to you`, message: e.name, link: `/enquiries/${e._id}` });
  created(res, e);
}

export async function updateEnquiry(req, res) {
  const e = await Enquiry.findById(assertObjectId(req.params.id));
  if (!e) throw notFound('Enquiry');
  const before = { status: e.status, assignedTo: e.assignedTo };
  if (req.body.status) {
    if (req.body.status === 'converted' && !e.customer) throw new AppError(400, 'Use “Convert to customer” to convert an enquiry');
    e.status = req.body.status;
  }
  if (req.body.assignedTo !== undefined) {
    e.assignedTo = req.body.assignedTo || undefined;
    if (e.assignedTo && String(e.assignedTo) !== String(before.assignedTo)) {
      await notifyUsers([e.assignedTo], { type: 'assignment', title: `Enquiry ${e.reference} assigned to you`, message: e.name, link: `/enquiries/${e._id}` });
    }
  }
  await e.save();
  await audit(req, { action: 'enquiries.updated', module: 'enquiries', entityType: 'Enquiry', entityId: e._id, summary: `Updated enquiry ${e.reference}`, changes: { before, after: { status: e.status, assignedTo: e.assignedTo } } });
  ok(res, e);
}

export async function addEnquiryNote(req, res) {
  const e = await Enquiry.findById(assertObjectId(req.params.id));
  if (!e) throw notFound('Enquiry');
  e.notes.push({ text: req.body.text, by: req.user._id });
  if (e.status === 'new') e.status = 'contacted';
  await e.save();
  await audit(req, { action: 'enquiries.note_added', module: 'enquiries', entityType: 'Enquiry', entityId: e._id, summary: `Added note to ${e.reference}` });
  created(res, e.notes.at(-1));
}

async function createCustomerDoc(data, userId, session) {
  const code = await generateNumber(await prefixFor('customer'), { session, padding: 4, date: new Date() });
  const [c] = await Customer.create([{
    ...data,
    code,
    email: data.email || undefined,
    gstin: data.gstin || undefined,
    assignedManager: data.assignedManager || undefined,
    phoneNormalized: normalizePhone(data.phone),
    openingBalance: data.openingBalance !== undefined && data.openingBalance !== '' ? toPaise(data.openingBalance, { field: 'Opening balance', allowNegative: true }) : 0,
    createdBy: userId,
  }], { session });
  return c;
}

async function createProjectDoc(data, { customerId, enquiryId, userId }, session) {
  const code = await generateNumber(await prefixFor('project'), { session });
  const [p] = await Project.create([{
    ...data, code, customer: customerId, enquiry: enquiryId, manager: data.manager || undefined, status: data.status || 'planning', createdBy: userId,
    history: [{ by: userId, action: 'created', note: 'Project created' }],
  }], { session });
  await ProjectStage.insertMany(DEFAULT_STAGES.map((name, i) => ({ project: p._id, name, order: i + 1 })), { session });
  return p;
}
export { createProjectDoc };

/** Converts an enquiry into a customer (and optionally a project) atomically, with duplicate checks. */
export async function convertEnquiry(req, res) {
  const id = assertObjectId(req.params.id);
  const body = req.body;
  const result = await withTransaction(async (session) => {
    const e = await Enquiry.findById(id).session(session);
    if (!e) throw notFound('Enquiry');
    if (e.customer) throw new AppError(409, `Enquiry already converted to customer`, { customer: e.customer }, 'ALREADY_CONVERTED');
    let customer;
    if (body.existingCustomerId) {
      customer = await Customer.findById(body.existingCustomerId).session(session);
      if (!customer) throw notFound('Customer');
    } else {
      const data = { name: e.name, phone: e.phone, email: e.email, address: { line1: e.location }, source: 'website', status: 'active', notes: e.description, ...(body.customer || {}) };
      const dups = await findDuplicates({ phone: data.phone, email: data.email });
      if (dups.length && !body.confirmDuplicate) throw new AppError(409, 'A customer with the same phone or email already exists', { duplicates: dups }, 'POSSIBLE_DUPLICATE');
      customer = await createCustomerDoc({ ...data, enquiry: e._id }, req.user._id, session);
    }
    let project = null;
    if (body.createProject) {
      const pd = body.project || { name: `${customer.name} — ${e.projectType || e.service || 'Project'}` };
      project = await createProjectDoc({ ...pd, siteAddress: pd.siteAddress || e.location, plotArea: e.plotSize, description: e.description }, { customerId: customer._id, enquiryId: e._id, userId: req.user._id }, session);
      await logActivity({ project: project._id, type: 'created', message: `Project created from enquiry ${e.reference}`, actor: req.user._id }, session);
    }
    e.customer = customer._id;
    e.project = project?._id;
    e.status = 'converted';
    e.convertedAt = new Date();
    e.convertedBy = req.user._id;
    await e.save({ session });
    return { enquiry: e, customer, project };
  });
  await audit(req, { action: 'enquiries.converted', module: 'enquiries', entityType: 'Enquiry', entityId: result.enquiry._id, summary: `Converted ${result.enquiry.reference} to customer ${result.customer.code}${result.project ? ` and project ${result.project.code}` : ''}` });
  ok(res, { customer: result.customer, project: result.project });
}

// ---------------- Customers ----------------
export async function listCustomers(req, res) {
  const filter = { ...searchFilter(req.query.q, ['name', 'phone', 'email', 'code', 'address.city']) };
  if (req.query.status) filter.status = String(req.query.status);
  else filter.status = { $ne: 'archived' };
  if (req.query.source) filter.source = String(req.query.source);
  // Scoped users only see customers of their assigned projects
  const scope = await getProjectScope(req);
  if (scope !== null) {
    const ids = await Project.distinct('customer', { _id: { $in: scope } });
    filter._id = { $in: ids };
  }
  if (req.query.format === 'csv') {
    const rows = await Customer.find(filter).sort({ name: 1 }).limit(10000).lean();
    return sendCsv(res, 'acw-customers.csv', rows, [
      { label: 'Code', value: 'code' }, { label: 'Name', value: 'name' }, { label: 'Phone', value: 'phone' }, { label: 'Email', value: 'email' },
      { label: 'City', value: (r) => r.address?.city }, { label: 'GSTIN', value: 'gstin' }, { label: 'Status', value: 'status' }, { label: 'Source', value: 'source' }, { label: 'Created', value: 'createdAt' },
    ]);
  }
  const pg = parsePagination(req.query);
  const sort = parseSort(req.query.sort, ['name', 'createdAt', 'code']);
  const { items, meta } = await paginate(Customer, filter, pg, { sort });
  const ids = items.map((c) => c._id);
  const seesFinance = ['invoices:view', 'payments:view', 'ledger:view'].some((p) => hasPermission(req.user, p));
  const [projCounts, outstanding] = await Promise.all([
    Project.aggregate([{ $match: { customer: { $in: ids }, archivedAt: null } }, { $group: { _id: '$customer', total: { $sum: 1 }, active: { $sum: { $cond: [{ $in: ['$status', ['in_progress', 'approved', 'design', 'planning', 'quotation']] }, 1, 0] } } } }]),
    Invoice.aggregate([{ $match: { customer: { $in: ids }, status: { $in: ['issued', 'partially_paid', 'overdue'] } } }, { $group: { _id: '$customer', outstanding: { $sum: '$outstanding' } } }]),
  ]);
  const counts = await Customer.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  ok(res, items.map((c) => ({
    ...c,
    projectCount: projCounts.find((p) => String(p._id) === String(c._id))?.total || 0,
    activeProjects: projCounts.find((p) => String(p._id) === String(c._id))?.active || 0,
    outstanding: seesFinance ? outstanding.find((o) => String(o._id) === String(c._id))?.outstanding || 0 : undefined,
    openingBalance: seesFinance ? c.openingBalance : undefined,
  })), { ...meta, counts: Object.fromEntries(counts.map((x) => [x._id, x.n])) });
}

async function assertCustomerAccess(req, customerId) {
  const scope = await getProjectScope(req);
  if (scope === null) return;
  if (!(await Project.exists({ _id: { $in: scope }, customer: customerId }))) throw new AppError(403, 'You do not have access to this customer', undefined, 'FORBIDDEN');
}

export async function getCustomer(req, res) {
  const id = assertObjectId(req.params.id);
  await assertCustomerAccess(req, id);
  const c = await Customer.findById(id).populate('assignedManager', 'name').populate('enquiry', 'reference submittedAt').lean();
  if (!c) throw notFound('Customer');
  const projectFilter = await scopeFilter(req, { customer: id }, '_id');
  const [projects, invoiceAgg, paid, recentComms, documents, estimates] = await Promise.all([
    Project.find({ customer: id, ...(projectFilter._id ? { _id: projectFilter._id } : {}) }).select('code name status startDate expectedCompletionDate budget projectType city').sort({ createdAt: -1 }).lean(),
    Invoice.aggregate([{ $match: { customer: id, status: { $nin: ['draft', 'cancelled'] } } }, { $group: { _id: null, billed: { $sum: '$totals.grandTotal' }, outstanding: { $sum: '$outstanding' }, credited: { $sum: '$creditedAmount' } } }]),
    Payment.aggregate([{ $match: { customer: id, status: 'recorded' } }, { $group: { _id: null, received: { $sum: '$amount' }, unallocated: { $sum: '$unallocatedAmount' } } }]),
    CommunicationLog.find({ customer: id }).sort({ createdAt: -1 }).limit(10).populate('sentBy', 'name').lean(),
    FileMetadata.find({ customer: id, archivedAt: null }).sort({ createdAt: -1 }).limit(50).select('originalName category mimeType size createdAt project').lean(),
    Estimate.find({ customer: id }).select('number title status currentVersion versions.version versions.totals.grandTotal createdAt').sort({ createdAt: -1 }).limit(20).lean(),
  ]);
  const inv = invoiceAgg[0] || { billed: 0, outstanding: 0, credited: 0 };
  const pay = paid[0] || { received: 0, unallocated: 0 };
  const u = req.user;
  const seesFinance = ['invoices:view', 'payments:view', 'ledger:view'].some((p) => hasPermission(u, p));
  if (!seesFinance) { delete c.openingBalance; delete c.openingBalanceDate; }
  ok(res, {
    ...c,
    projects: seesFinance ? projects : projects.map(({ budget, ...p }) => p),
    financials: seesFinance ? { billed: inv.billed, outstanding: inv.outstanding, credited: inv.credited, received: pay.received, advanceAvailable: pay.unallocated, openingBalance: c.openingBalance || 0 } : null,
    communications: hasPermission(u, 'communications:view') ? recentComms : null,
    documents: hasPermission(u, 'documents:view') ? documents : null,
    estimates: !hasPermission(u, 'estimates:view') ? null : estimates.map((e) => ({ _id: e._id, number: e.number, title: e.title, status: e.status, total: e.versions?.find((v) => v.version === e.currentVersion)?.totals?.grandTotal || 0, createdAt: e.createdAt })),
  });
}

export async function createCustomer(req, res) {
  const { confirmDuplicate, ...data } = req.body;
  const dups = await findDuplicates({ phone: data.phone, email: data.email });
  if (dups.length && !confirmDuplicate) throw new AppError(409, 'A customer with the same phone or email already exists', { duplicates: dups }, 'POSSIBLE_DUPLICATE');
  const c = await createCustomerDoc(data, req.user._id);
  await audit(req, { action: 'customers.created', module: 'customers', entityType: 'Customer', entityId: c._id, summary: `Created customer ${c.code} · ${c.name}` });
  created(res, c);
}

export async function updateCustomer(req, res) {
  const id = assertObjectId(req.params.id);
  await assertCustomerAccess(req, id);
  const c = await Customer.findById(id);
  if (!c) throw notFound('Customer');
  const { confirmDuplicate, openingBalance, ...data } = req.body;
  if ((data.phone && normalizePhone(data.phone) !== c.phoneNormalized) || (data.email && data.email !== c.email)) {
    const dups = await findDuplicates({ phone: data.phone || c.phone, email: data.email || c.email, excludeId: c._id });
    if (dups.length && !confirmDuplicate) throw new AppError(409, 'Another customer has the same phone or email', { duplicates: dups }, 'POSSIBLE_DUPLICATE');
  }
  const before = c.toObject();
  Object.assign(c, data);
  if (data.phone) c.phoneNormalized = normalizePhone(data.phone);
  if (data.email === '') c.email = undefined;
  if (data.assignedManager === '') c.assignedManager = undefined;
  if (openingBalance !== undefined) {
    if (!req.user.permissions.includes('*') && !req.user.permissions.includes('ledger:manage')) throw new AppError(403, 'Changing the opening balance requires ledger management permission');
    c.openingBalance = openingBalance === '' ? 0 : toPaise(openingBalance, { field: 'Opening balance', allowNegative: true });
  }
  await c.save();
  const changed = Object.keys(data).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(c.toObject()[k]));
  await audit(req, { action: 'customers.updated', module: 'customers', entityType: 'Customer', entityId: c._id, summary: `Updated customer ${c.code}`, changes: { fields: changed, ...(openingBalance !== undefined ? { openingBalance: { from: before.openingBalance, to: c.openingBalance } } : {}) } });
  ok(res, c);
}

export async function archiveCustomer(req, res) {
  const c = await Customer.findById(assertObjectId(req.params.id));
  if (!c) throw notFound('Customer');
  const active = await Project.countDocuments({ customer: c._id, status: { $in: ['in_progress', 'approved', 'on_hold'] }, archivedAt: null });
  if (active && req.body?.force !== true) throw new AppError(409, `This customer has ${active} active project(s). Complete or archive them first.`, { activeProjects: active }, 'HAS_ACTIVE_PROJECTS');
  c.status = c.status === 'archived' ? 'active' : 'archived';
  c.archivedAt = c.status === 'archived' ? new Date() : undefined;
  await c.save();
  await audit(req, { action: c.status === 'archived' ? 'customers.archived' : 'customers.restored', module: 'customers', entityType: 'Customer', entityId: c._id, summary: `${c.status === 'archived' ? 'Archived' : 'Restored'} customer ${c.code}` });
  ok(res, c);
}

export async function customerOptions(req, res) {
  const filter = { status: { $ne: 'archived' } };
  if (req.query.q) filter.$or = [{ name: new RegExp(escapeRegex(String(req.query.q).slice(0, 60)), 'i') }, { phone: new RegExp(escapeRegex(String(req.query.q).slice(0, 20))) }, { code: new RegExp(escapeRegex(String(req.query.q).slice(0, 20)), 'i') }];
  const scope = await getProjectScope(req);
  if (scope !== null) filter._id = { $in: await Project.distinct('customer', { _id: { $in: scope } }) };
  ok(res, await Customer.find(filter).select('code name phone email address gstin').sort({ name: 1 }).limit(30).lean());
}

export async function userOptions(_req, res) {
  ok(res, await User.find({ status: 'active' }).select('name email designation role').populate('role', 'name key').sort({ name: 1 }).lean());
}

export { mongoose };
