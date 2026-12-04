import { z } from 'zod';
import { PROJECT_STATUSES, PROJECT_TYPES, STAGE_STATUSES, TASK_STATUSES } from '../constants/enums.js';
import { DEFAULT_HANDOVER_CHECKLIST } from '../constants/content.js';
import {
  AdditionalWorkRequest, Customer, DailyWorkRegister, DelayRecord, Design, Expense, FileMetadata, Invoice, MaterialSupply,
  Payment, Project, ProjectActivity, ProjectMaterialPlan, ProjectStage, SiteIssue, SiteVisit, WorkAssignment,
} from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { assertProjectAccess, audit, getProjectScope, logActivity, notifyUsers, scopeFilter } from '../services/core.js';
import { createProjectDoc } from './crm.controller.js';
import { hasPermission } from '../constants/permissions.js';
import { storeUploads } from '../services/files.js';
import { AppError, forbidden, notFound } from '../utils/AppError.js';
import { assertObjectId, created, ok, paginate, parsePagination, parseSort, searchFilter, sendCsv } from '../utils/http.js';
import { multiplyQtyRate, toPaise } from '../utils/money.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const money = z.union([z.string(), z.number()]).optional();
const date = z.coerce.date().optional().or(z.literal('').transform(() => undefined)).or(z.null().transform(() => undefined));

const projectBody = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(200),
  customer: objectId,
  projectType: z.enum(PROJECT_TYPES).optional(),
  configuration: opt(200), siteAddress: opt(400), city: opt(120), description: opt(5000),
  plotArea: opt(80), plotDimensions: opt(80), builtUpArea: opt(80),
  floors: z.coerce.number().int().min(0).max(50).optional().or(z.literal('').transform(() => undefined)),
  startDate: date, expectedCompletionDate: date,
  budget: money,
  budgetBreakdown: z.object({ design: money, material: money, labour: money, supervision: money, other: money }).partial().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  manager: objectId.optional().or(z.literal('')),
  team: z.array(objectId).max(100).optional(),
  notes: opt(5000),
});

export const schemas = {
  create: projectBody,
  update: projectBody.partial().extend({ statusNote: opt(1000) }),
  publicProfile: z.object({
    isPublic: z.boolean(),
    title: opt(200), summary: opt(2000), category: opt(80), location: opt(200),
    highlights: z.array(z.string().trim().max(300)).max(12).optional(), showStatus: z.boolean().optional(),
    coverImage: objectId.optional().or(z.literal('')).or(z.null()), gallery: z.array(objectId).max(24).optional(),
  }),
  stage: z.object({
    name: z.string().trim().min(2).max(160), description: opt(2000), responsible: z.array(objectId).max(20).optional(),
    plannedStart: date, plannedEnd: date, actualStart: date, actualEnd: date,
    progress: z.coerce.number().int().min(0).max(100).optional(), status: z.enum(STAGE_STATUSES).optional(), notes: opt(4000),
    order: z.coerce.number().int().min(0).max(1000).optional(),
  }),
  stageReorder: z.object({ order: z.array(objectId).min(1).max(200) }),
  completion: z.object({ note: opt(2000) }),
  decision: z.object({ approve: z.boolean(), note: opt(2000) }),
  task: z.object({
    title: z.string().trim().min(2).max(200), description: opt(3000), stage: objectId.optional().or(z.literal('')),
    isMilestone: z.boolean().optional(), assignedUsers: z.array(objectId).max(30).optional(), assignedLabour: z.array(objectId).max(100).optional(),
    startDate: date, dueDate: date, status: z.enum(TASK_STATUSES).optional(),
  }),
  handover: z.object({
    status: z.enum(['not_started', 'prepared', 'completed']).optional(),
    checklist: z.array(z.object({ item: z.string().trim().min(1).max(200), done: z.boolean() })).max(50).optional(),
    handoverDate: date, receivedBy: opt(160), notes: opt(4000), finalInspectionDate: date, finalInspectionNotes: opt(4000),
  }),
};

const STATUS_FLOW = {
  enquiry: ['planning', 'design', 'quotation', 'cancelled'],
  planning: ['design', 'quotation', 'approved', 'on_hold', 'cancelled'],
  design: ['planning', 'quotation', 'approved', 'on_hold', 'cancelled'],
  quotation: ['design', 'approved', 'on_hold', 'cancelled'],
  approved: ['in_progress', 'on_hold', 'cancelled'],
  in_progress: ['on_hold', 'completed', 'cancelled'],
  on_hold: ['planning', 'design', 'quotation', 'approved', 'in_progress', 'cancelled'],
  completed: ['in_progress', 'handed_over'],
  handed_over: [],
  cancelled: ['planning'],
};

function moneyFields(body) {
  const out = { ...body };
  if (body.budget !== undefined) out.budget = body.budget === '' ? 0 : toPaise(body.budget, { field: 'Budget' });
  if (body.budgetBreakdown) {
    out.budgetBreakdown = Object.fromEntries(Object.entries(body.budgetBreakdown).map(([k, v]) => [k, v === '' || v === undefined ? 0 : toPaise(v, { field: `${k} budget` })]));
  }
  if (out.manager === '') out.manager = undefined;
  return out;
}

async function loadProject(req, id, { lean = true } = {}) {
  const pid = assertObjectId(id, 'project id');
  await assertProjectAccess(req, pid);
  const q = Project.findById(pid);
  const p = lean ? await q.lean() : await q;
  if (!p) throw notFound('Project');
  return p;
}
export { loadProject };

/** Budget figures are financial data: hidden from roles without finance visibility (e.g. site supervisors). */
const seesBudget = (u) => ['invoices:view', 'reports:financial', 'estimates:view', 'expenses:approve'].some((x) => hasPermission(u, x));
const stripBudget = (p) => { const { budget, budgetBreakdown, ...rest } = p; return rest; };

export async function listProjects(req, res) {
  let filter = { ...searchFilter(req.query.q, ['name', 'code', 'city', 'siteAddress']) };
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  if (req.query.archived === 'true') filter.archivedAt = { $ne: null };
  else filter.archivedAt = null;
  if (req.query.customer) filter.customer = assertObjectId(req.query.customer);
  if (req.query.manager) filter.manager = assertObjectId(req.query.manager);
  if (req.query.projectType) filter.projectType = String(req.query.projectType);
  filter = await scopeFilter(req, filter, '_id');
  if (req.query.format === 'csv') {
    const rows = await Project.find(filter).populate('customer', 'name').populate('manager', 'name').sort({ createdAt: -1 }).limit(5000).lean();
    return sendCsv(res, 'acw-projects.csv', rows, [
      { label: 'Code', value: 'code' }, { label: 'Project', value: 'name' }, { label: 'Customer', value: (r) => r.customer?.name },
      { label: 'Type', value: 'projectType' }, { label: 'City', value: 'city' }, { label: 'Status', value: 'status' }, { label: 'Manager', value: (r) => r.manager?.name },
      { label: 'Start', value: 'startDate' }, { label: 'Expected completion', value: 'expectedCompletionDate' }, ...(seesBudget(req.user) ? [{ label: 'Budget (INR)', value: (r) => (r.budget / 100).toFixed(2) }] : []),
    ]);
  }
  const pg = parsePagination(req.query);
  const sort = parseSort(req.query.sort, ['name', 'createdAt', 'startDate', 'expectedCompletionDate', 'code']);
  const { items, meta } = await paginate(Project, filter, pg, { sort, populate: [{ path: 'customer', select: 'name code phone' }, { path: 'manager', select: 'name' }] });
  const ids = items.map((p) => p._id);
  const stages = await ProjectStage.aggregate([{ $match: { project: { $in: ids } } }, { $group: { _id: '$project', avg: { $avg: '$progress' }, total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } }]);
  const scoped = await scopeFilter(req, { archivedAt: null }, '_id');
  const counts = await Project.aggregate([{ $match: scoped }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  ok(res, items.map((p) => {
    const s = stages.find((x) => String(x._id) === String(p._id));
    const row = seesBudget(req.user) ? p : stripBudget(p);
    return { ...row, progress: s ? Math.round(s.avg) : 0, stagesDone: s?.done || 0, stagesTotal: s?.total || 0 };
  }), { ...meta, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}

export async function projectOptions(req, res) {
  const filter = await scopeFilter(req, { archivedAt: null, ...(req.query.active === 'true' ? { status: { $nin: ['cancelled', 'handed_over'] } } : {}), ...(req.query.customer ? { customer: assertObjectId(req.query.customer) } : {}) }, '_id');
  ok(res, await Project.find(filter).select('code name customer status siteAddress').populate('customer', 'name code').sort({ createdAt: -1 }).limit(300).lean());
}

/** Financial snapshot of a project, all values computed on the server in paise. */
export async function projectFinancials(projectId) {
  const [plans, supplies, expenses, invoices, payments, addl] = await Promise.all([
    ProjectMaterialPlan.find({ project: projectId, status: 'active' }).select('plannedQtyMilli projectRate').lean(),
    MaterialSupply.aggregate([{ $match: { project: projectId } }, { $group: { _id: null, amount: { $sum: '$amount' }, transport: { $sum: '$transportCharge' } } }]),
    Expense.aggregate([{ $match: { project: projectId, status: 'approved' } }, { $group: { _id: '$category', amount: { $sum: '$amount' } } }]),
    Invoice.aggregate([{ $match: { project: projectId, status: { $nin: ['draft', 'cancelled'] } } }, { $group: { _id: '$category', billed: { $sum: '$totals.grandTotal' }, outstanding: { $sum: '$outstanding' }, paid: { $sum: '$amountPaid' }, credited: { $sum: '$creditedAmount' } } }]),
    Payment.aggregate([{ $match: { project: projectId, status: 'recorded' } }, { $group: { _id: null, received: { $sum: '$amount' }, unallocated: { $sum: '$unallocatedAmount' } } }]),
    AdditionalWorkRequest.aggregate([{ $match: { project: projectId, status: { $in: ['customer_approved', 'in_progress', 'completed'] } } }, { $group: { _id: null, amount: { $sum: '$estimatedCost' } } }]),
  ]);
  const plannedMaterial = plans.reduce((s, p) => s + multiplyQtyRate(p.plannedQtyMilli, p.projectRate), 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const billed = invoices.reduce((s, i) => s + i.billed, 0);
  const outstanding = invoices.reduce((s, i) => s + i.outstanding, 0);
  return {
    plannedMaterialCost: plannedMaterial,
    suppliedMaterialValue: supplies[0]?.amount || 0,
    transportCharges: supplies[0]?.transport || 0,
    expenses: expenseTotal,
    expensesByCategory: Object.fromEntries(expenses.map((e) => [e._id, e.amount])),
    billed,
    billedByCategory: Object.fromEntries(invoices.map((i) => [i._id, i.billed])),
    outstanding,
    received: payments[0]?.received || 0,
    advanceAvailable: payments[0]?.unallocated || 0,
    approvedAdditionalWork: addl[0]?.amount || 0,
  };
}

export async function getProject(req, res) {
  const p = await loadProject(req, req.params.id);
  const full = await Project.findById(p._id).populate('customer', 'code name phone email address gstin').populate('manager', 'name email phone').populate('team', 'name designation').populate('enquiry', 'reference').populate('handover.recordedBy', 'name').lean();
  const canFinance = hasPermission(req.user, 'invoices:view') || hasPermission(req.user, 'reports:financial');
  const [stages, activity, counts, financials] = await Promise.all([
    ProjectStage.find({ project: p._id }).sort({ order: 1 }).populate('responsible', 'name').lean(),
    ProjectActivity.find({ project: p._id }).sort({ createdAt: -1 }).limit(15).populate('actor', 'name').lean(),
    Promise.all([
      Design.countDocuments({ project: p._id, archivedAt: null }), DailyWorkRegister.countDocuments({ project: p._id }),
      SiteIssue.countDocuments({ project: p._id, status: { $in: ['open', 'in_progress'] } }), DelayRecord.countDocuments({ project: p._id, status: 'open' }),
      WorkAssignment.countDocuments({ project: p._id, status: { $nin: ['completed', 'cancelled'] } }), FileMetadata.countDocuments({ project: p._id, archivedAt: null }),
      SiteVisit.countDocuments({ project: p._id, status: 'scheduled', scheduledAt: { $gte: new Date() } }),
      Design.countDocuments({ project: p._id, status: 'under_review' }),
      AdditionalWorkRequest.countDocuments({ project: p._id, status: { $in: ['requested', 'estimated'] } }),
    ]),
    canFinance ? projectFinancials(p._id) : null,
  ]);
  const progress = stages.length ? Math.round(stages.reduce((s, x) => s + (x.progress || 0), 0) / stages.length) : 0;
  const [designs, reports, openIssues, openDelays, openTasks, documents, upcomingVisits, designsInReview, pendingChangeRequests] = counts;
  ok(res, {
    ...(seesBudget(req.user) ? full : stripBudget(full)),
    progress,
    currentStage: stages.find((s) => s.status === 'in_progress') || stages.find((s) => s.status !== 'completed') || null,
    stages,
    activity,
    counts: { designs, reports, openIssues, openDelays, openTasks, documents, upcomingVisits, designsInReview, pendingChangeRequests },
    financials,
    allowedTransitions: STATUS_FLOW[full.status] || [],
  });
}

export async function createProject(req, res) {
  const data = moneyFields(req.body);
  if (!(await Customer.exists({ _id: data.customer, status: { $ne: 'archived' } }))) throw notFound('Customer');
  const p = await withTransaction(async (session) => {
    const proj = await createProjectDoc(data, { customerId: data.customer, userId: req.user._id }, session);
    await logActivity({ project: proj._id, type: 'created', message: `Project ${proj.code} created`, actor: req.user._id }, session);
    return proj;
  });
  const recipients = [p.manager, ...(p.team || [])].filter((u) => u && String(u) !== String(req.user._id));
  await notifyUsers(recipients, { type: 'assignment', title: `You were assigned to ${p.name}`, message: p.code, link: `/projects/${p._id}` });
  await audit(req, { action: 'projects.created', module: 'projects', entityType: 'Project', entityId: p._id, summary: `Created project ${p.code} · ${p.name}` });
  created(res, p);
}

export async function updateProject(req, res) {
  const p = await loadProject(req, req.params.id, { lean: false });
  const { statusNote, ...raw } = req.body;
  const data = moneyFields(raw);
  const before = p.toObject();
  if (data.status && data.status !== p.status) {
    const allowed = STATUS_FLOW[p.status] || [];
    if (!allowed.includes(data.status)) throw new AppError(400, `Cannot change status from ${p.status.replace('_', ' ')} to ${data.status.replace('_', ' ')}`, { allowed }, 'INVALID_TRANSITION');
    if (data.status === 'handed_over' && p.handover?.status !== 'completed') throw new AppError(400, 'Complete the handover record before marking the project as handed over');
    if (data.status === 'cancelled' && !statusNote) throw new AppError(422, 'A reason is required to cancel a project');
    if (data.status === 'completed') p.actualCompletionDate = p.actualCompletionDate || new Date();
    p.history.push({ by: req.user._id, action: 'status_changed', note: statusNote, changes: { from: p.status, to: data.status } });
  }
  const prevTeam = (p.team || []).map(String);
  const prevManager = p.manager ? String(p.manager) : null;
  Object.assign(p, data);
  await p.save();
  const changed = Object.keys(data).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(p.toObject()[k]));
  if (data.status && data.status !== before.status) {
    await logActivity({ project: p._id, type: 'status', message: `Status changed from ${before.status.replace('_', ' ')} to ${p.status.replace('_', ' ')}${statusNote ? ` — ${statusNote}` : ''}`, actor: req.user._id });
  } else if (changed.length) {
    await logActivity({ project: p._id, type: 'updated', message: `Project details updated (${changed.join(', ')})`, actor: req.user._id });
  }
  const newly = [...(p.team || []).map(String).filter((t) => !prevTeam.includes(t)), ...(p.manager && String(p.manager) !== prevManager ? [String(p.manager)] : [])];
  await notifyUsers(newly.filter((u) => u !== String(req.user._id)), { type: 'assignment', title: `You were assigned to ${p.name}`, message: p.code, link: `/projects/${p._id}` });
  await audit(req, { action: 'projects.updated', module: 'projects', entityType: 'Project', entityId: p._id, summary: `Updated project ${p.code}`, changes: { fields: changed, ...(data.status && data.status !== before.status ? { status: { from: before.status, to: p.status } } : {}), ...(data.budget !== undefined && data.budget !== before.budget ? { budget: { from: before.budget, to: p.budget } } : {}) } });
  ok(res, p);
}

export async function archiveProject(req, res) {
  const p = await loadProject(req, req.params.id, { lean: false });
  p.archivedAt = p.archivedAt ? undefined : new Date();
  if (p.archivedAt) p.isPublic = false;
  await p.save();
  await audit(req, { action: p.archivedAt ? 'projects.archived' : 'projects.restored', module: 'projects', entityType: 'Project', entityId: p._id, summary: `${p.archivedAt ? 'Archived' : 'Restored'} project ${p.code}` });
  ok(res, p);
}

export async function updatePublicProfile(req, res) {
  const p = await loadProject(req, req.params.id, { lean: false });
  const { isPublic, ...profile } = req.body;
  if (isPublic && ['cancelled'].includes(p.status)) throw new AppError(400, 'Cancelled projects cannot be published');
  const imgs = [profile.coverImage, ...(profile.gallery || [])].filter(Boolean);
  if (imgs.length) {
    const files = await FileMetadata.find({ _id: { $in: imgs }, project: p._id, mimeType: /^image\// }).select('_id').lean();
    if (files.length !== new Set(imgs.map(String)).size) throw new AppError(400, 'Public images must be image files uploaded to this project');
    await FileMetadata.updateMany({ _id: { $in: imgs } }, { $set: { visibility: 'public' } });
  }
  p.isPublic = isPublic;
  p.publicProfile = { ...(p.publicProfile?.toObject?.() || {}), ...profile, coverImage: profile.coverImage || undefined };
  await p.save();
  await audit(req, { action: 'projects.public_profile', module: 'publicContent', entityType: 'Project', entityId: p._id, summary: `${isPublic ? 'Published' : 'Unpublished'} ${p.code} on the public portfolio` });
  ok(res, p);
}

export async function projectActivity(req, res) {
  const p = await loadProject(req, req.params.id);
  const pg = parsePagination(req.query, { defaultLimit: 30 });
  const { items, meta } = await paginate(ProjectActivity, { project: p._id }, pg, { sort: { createdAt: -1 }, populate: { path: 'actor', select: 'name' } });
  ok(res, items, meta);
}

// ---------------- Stages ----------------
export async function listStages(req, res) {
  const p = await loadProject(req, req.params.id);
  ok(res, await ProjectStage.find({ project: p._id }).sort({ order: 1 }).populate('responsible', 'name').populate('history.by', 'name').populate('approvedBy', 'name').populate('completionRequest.by', 'name').lean());
}

export async function addStage(req, res) {
  const p = await loadProject(req, req.params.id);
  const max = await ProjectStage.findOne({ project: p._id }).sort({ order: -1 }).select('order').lean();
  const s = await ProjectStage.create({ ...req.body, project: p._id, order: req.body.order ?? (max?.order || 0) + 1, history: [{ by: req.user._id, action: 'created' }] });
  await logActivity({ project: p._id, type: 'stage', message: `Stage “${s.name}” added`, actor: req.user._id });
  await audit(req, { action: 'stages.created', module: 'projects', entityType: 'ProjectStage', entityId: s._id, summary: `Added stage ${s.name} to ${p.code}` });
  created(res, s);
}

export async function updateStage(req, res) {
  const p = await loadProject(req, req.params.id);
  const s = await ProjectStage.findOne({ _id: assertObjectId(req.params.stageId), project: p._id });
  if (!s) throw notFound('Stage');
  const before = { status: s.status, progress: s.progress, plannedStart: s.plannedStart, plannedEnd: s.plannedEnd };
  const data = { ...req.body };
  if (data.status === 'completed' && s.status !== 'completed' && !hasPermission(req.user, 'projects:approve') && !hasPermission(req.user, 'siteOps:approve')) {
    throw forbidden('Completing a stage requires approval. Use “Request completion” instead.');
  }
  Object.assign(s, data);
  if (data.status === 'in_progress' && !s.actualStart) s.actualStart = new Date();
  if (data.status === 'completed') { s.progress = 100; s.actualEnd = s.actualEnd || new Date(); s.approvedBy = req.user._id; s.approvedAt = new Date(); }
  if (data.progress > 0 && s.status === 'not_started') { s.status = 'in_progress'; s.actualStart = s.actualStart || new Date(); }
  s.history.push({ by: req.user._id, action: 'updated', changes: { before, after: { status: s.status, progress: s.progress } } });
  await s.save();
  if (before.status !== s.status || before.progress !== s.progress) {
    await logActivity({ project: p._id, type: 'stage', message: `${s.name}: ${s.status.replace(/_/g, ' ')} · ${s.progress}%`, actor: req.user._id });
  }
  await audit(req, { action: 'stages.updated', module: 'projects', entityType: 'ProjectStage', entityId: s._id, summary: `Updated stage ${s.name} (${p.code})`, changes: { before, after: { status: s.status, progress: s.progress } } });
  ok(res, s);
}

export async function deleteStage(req, res) {
  const p = await loadProject(req, req.params.id);
  const s = await ProjectStage.findOne({ _id: assertObjectId(req.params.stageId), project: p._id });
  if (!s) throw notFound('Stage');
  if (s.status !== 'not_started' || s.progress > 0) throw new AppError(400, 'Only stages that have not started can be removed');
  await s.deleteOne();
  await logActivity({ project: p._id, type: 'stage', message: `Stage “${s.name}” removed`, actor: req.user._id });
  await audit(req, { action: 'stages.deleted', module: 'projects', entityType: 'ProjectStage', entityId: s._id, summary: `Removed stage ${s.name} from ${p.code}` });
  ok(res, { deleted: true });
}

export async function reorderStages(req, res) {
  const p = await loadProject(req, req.params.id);
  const ids = req.body.order;
  const count = await ProjectStage.countDocuments({ project: p._id, _id: { $in: ids } });
  if (count !== ids.length) throw new AppError(400, 'Stage list does not match this project');
  for (const [i, id] of ids.entries()) await ProjectStage.updateOne({ _id: id, project: p._id }, { $set: { order: i + 1 } });
  await audit(req, { action: 'stages.reordered', module: 'projects', entityType: 'Project', entityId: p._id, summary: `Reordered stages of ${p.code}` });
  ok(res, { reordered: true });
}

export async function requestStageCompletion(req, res) {
  const p = await loadProject(req, req.params.id);
  const s = await ProjectStage.findOne({ _id: assertObjectId(req.params.stageId), project: p._id });
  if (!s) throw notFound('Stage');
  if (s.status === 'completed') throw new AppError(400, 'Stage is already completed');
  const photos = req.files?.length ? await storeUploads(req.files, { module: 'stages', entityType: 'ProjectStage', entityId: s._id, project: p._id, category: 'site_photo', uploadedBy: req.user._id }, { kind: 'image' }) : [];
  s.status = 'completion_requested';
  s.completionRequest = { by: req.user._id, at: new Date(), note: req.body?.note };
  s.photos.push(...photos.map((f) => f._id));
  s.history.push({ by: req.user._id, action: 'completion_requested', note: req.body?.note });
  await s.save();
  await notifyUsers([p.manager], { type: 'approval', title: `Stage completion requested: ${s.name}`, message: p.name, link: `/projects/${p._id}/stages`, priority: 'high' });
  await logActivity({ project: p._id, type: 'stage', message: `Completion requested for ${s.name}`, actor: req.user._id });
  await audit(req, { action: 'stages.completion_requested', module: 'projects', entityType: 'ProjectStage', entityId: s._id, summary: `Requested completion of ${s.name} (${p.code})` });
  ok(res, s);
}

export async function decideStageCompletion(req, res) {
  const p = await loadProject(req, req.params.id);
  const s = await ProjectStage.findOne({ _id: assertObjectId(req.params.stageId), project: p._id });
  if (!s) throw notFound('Stage');
  if (s.status !== 'completion_requested') throw new AppError(400, 'There is no pending completion request for this stage');
  if (req.body.approve) {
    s.status = 'completed'; s.progress = 100; s.actualEnd = new Date(); s.approvedBy = req.user._id; s.approvedAt = new Date();
  } else {
    s.status = 'in_progress';
  }
  s.history.push({ by: req.user._id, action: req.body.approve ? 'completion_approved' : 'completion_rejected', note: req.body.note });
  await s.save();
  await notifyUsers([s.completionRequest?.by], { type: 'approval', title: `${s.name} completion ${req.body.approve ? 'approved' : 'returned'}`, message: req.body.note || p.name, link: `/projects/${p._id}/stages` });
  await logActivity({ project: p._id, type: 'stage', message: `${s.name} completion ${req.body.approve ? 'approved' : 'returned for rework'}`, actor: req.user._id });
  await audit(req, { action: req.body.approve ? 'stages.completion_approved' : 'stages.completion_rejected', module: 'projects', entityType: 'ProjectStage', entityId: s._id, summary: `${req.body.approve ? 'Approved' : 'Rejected'} completion of ${s.name} (${p.code})` });
  ok(res, s);
}

// ---------------- Tasks / work assignments ----------------
export async function listTasks(req, res) {
  const filter = {};
  if (req.params.id) { const p = await loadProject(req, req.params.id); filter.project = p._id; }
  else Object.assign(filter, await scopeFilter(req, {}));
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  if (req.query.mine === 'true') filter.assignedUsers = req.user._id;
  const items = await WorkAssignment.find(filter).sort({ dueDate: 1, createdAt: -1 }).limit(500)
    .populate('assignedUsers', 'name').populate('assignedLabour', 'name category').populate('stage', 'name').populate('project', 'name code').populate('completion.requestedBy', 'name').populate('approvedBy', 'name').lean();
  ok(res, items);
}

export async function createTask(req, res) {
  const p = await loadProject(req, req.params.id);
  const t = await WorkAssignment.create({ ...req.body, stage: req.body.stage || undefined, project: p._id, createdBy: req.user._id, history: [{ by: req.user._id, action: 'created' }] });
  await notifyUsers((t.assignedUsers || []).filter((u) => String(u) !== String(req.user._id)), { type: 'assignment', title: `New ${t.isMilestone ? 'milestone' : 'task'}: ${t.title}`, message: p.name, link: `/projects/${p._id}/tasks` });
  await logActivity({ project: p._id, type: 'task', message: `${t.isMilestone ? 'Milestone' : 'Task'} “${t.title}” created`, actor: req.user._id });
  await audit(req, { action: 'tasks.created', module: 'projects', entityType: 'WorkAssignment', entityId: t._id, summary: `Created task ${t.title} (${p.code})` });
  created(res, t);
}

export async function updateTask(req, res) {
  const p = await loadProject(req, req.params.id);
  const t = await WorkAssignment.findOne({ _id: assertObjectId(req.params.taskId), project: p._id });
  if (!t) throw notFound('Task');
  if (req.body.status === 'completed' && t.status !== 'completed' && !hasPermission(req.user, 'projects:approve') && !hasPermission(req.user, 'siteOps:approve')) {
    throw forbidden('Marking work as completed requires approval. Use “Request completion”.');
  }
  const before = { status: t.status, dueDate: t.dueDate };
  Object.assign(t, { ...req.body, stage: req.body.stage === '' ? undefined : (req.body.stage ?? t.stage) });
  if (req.body.status === 'completed' && before.status !== 'completed') { t.approvedBy = req.user._id; t.approvedAt = new Date(); }
  t.history.push({ by: req.user._id, action: 'updated', changes: { before, after: { status: t.status, dueDate: t.dueDate } } });
  await t.save();
  await audit(req, { action: 'tasks.updated', module: 'projects', entityType: 'WorkAssignment', entityId: t._id, summary: `Updated task ${t.title} (${p.code})`, changes: { before, after: { status: t.status } } });
  ok(res, t);
}

export async function deleteTask(req, res) {
  const p = await loadProject(req, req.params.id);
  const t = await WorkAssignment.findOne({ _id: assertObjectId(req.params.taskId), project: p._id });
  if (!t) throw notFound('Task');
  if (t.status === 'completed') throw new AppError(400, 'Completed work cannot be deleted');
  t.status = 'cancelled';
  t.history.push({ by: req.user._id, action: 'cancelled' });
  await t.save();
  await audit(req, { action: 'tasks.cancelled', module: 'projects', entityType: 'WorkAssignment', entityId: t._id, summary: `Cancelled task ${t.title} (${p.code})` });
  ok(res, { cancelled: true });
}

export async function requestTaskCompletion(req, res) {
  const p = await loadProject(req, req.params.id);
  const t = await WorkAssignment.findOne({ _id: assertObjectId(req.params.taskId), project: p._id });
  if (!t) throw notFound('Task');
  if (['completed', 'cancelled'].includes(t.status)) throw new AppError(400, `Task is already ${t.status}`);
  const photos = req.files?.length ? await storeUploads(req.files, { module: 'stages', entityType: 'WorkAssignment', entityId: t._id, project: p._id, category: 'site_photo', uploadedBy: req.user._id }, { kind: 'image' }) : [];
  t.status = 'completion_requested';
  t.completion = { requestedBy: req.user._id, requestedAt: new Date(), note: req.body?.note, photos: photos.map((f) => f._id) };
  t.history.push({ by: req.user._id, action: 'completion_requested', note: req.body?.note });
  await t.save();
  await notifyUsers([p.manager, t.createdBy], { type: 'approval', title: `Completion requested: ${t.title}`, message: p.name, link: `/projects/${p._id}/tasks`, priority: 'high' });
  await audit(req, { action: 'tasks.completion_requested', module: 'projects', entityType: 'WorkAssignment', entityId: t._id, summary: `Requested completion of ${t.title}` });
  ok(res, t);
}

export async function decideTaskCompletion(req, res) {
  const p = await loadProject(req, req.params.id);
  const t = await WorkAssignment.findOne({ _id: assertObjectId(req.params.taskId), project: p._id });
  if (!t) throw notFound('Task');
  if (t.status !== 'completion_requested') throw new AppError(400, 'No pending completion request');
  t.status = req.body.approve ? 'completed' : 'in_progress';
  if (req.body.approve) { t.approvedBy = req.user._id; t.approvedAt = new Date(); }
  t.history.push({ by: req.user._id, action: req.body.approve ? 'completion_approved' : 'completion_rejected', note: req.body.note });
  await t.save();
  await notifyUsers([t.completion?.requestedBy], { type: 'approval', title: `${t.title}: completion ${req.body.approve ? 'approved' : 'returned'}`, message: req.body.note || p.name, link: `/projects/${p._id}/tasks` });
  await logActivity({ project: p._id, type: 'task', message: `“${t.title}” ${req.body.approve ? 'approved as complete' : 'returned for rework'}`, actor: req.user._id });
  await audit(req, { action: req.body.approve ? 'tasks.completion_approved' : 'tasks.completion_rejected', module: 'projects', entityType: 'WorkAssignment', entityId: t._id, summary: `${req.body.approve ? 'Approved' : 'Rejected'} completion of ${t.title}` });
  ok(res, t);
}

// ---------------- Handover ----------------
export async function updateHandover(req, res) {
  const p = await loadProject(req, req.params.id, { lean: false });
  if (!['completed', 'handed_over', 'in_progress'].includes(p.status)) throw new AppError(400, 'Handover can be prepared once the project is in progress or completed');
  const current = p.handover?.toObject?.() || {};
  const next = { ...current, ...req.body, recordedBy: req.user._id };
  if (!next.checklist?.length) next.checklist = DEFAULT_HANDOVER_CHECKLIST.map((item) => ({ item, done: false }));
  if (next.status === 'completed') {
    if (!next.handoverDate || !next.receivedBy) throw new AppError(422, 'Handover date and received-by name are required to complete the handover');
    if (next.checklist.some((c) => !c.done)) throw new AppError(422, 'All checklist items must be completed before handover');
  }
  if (req.files?.length) {
    const files = await storeUploads(req.files, { module: 'handover', entityType: 'Project', entityId: p._id, project: p._id, customer: p.customer, category: 'handover', uploadedBy: req.user._id }, { kind: 'document' });
    next.documents = [...(current.documents || []), ...files.map((f) => f._id)];
  }
  p.handover = next;
  if (next.status === 'completed' && p.status === 'completed') {
    p.status = 'handed_over';
    p.history.push({ by: req.user._id, action: 'status_changed', changes: { from: 'completed', to: 'handed_over' }, note: 'Handover completed' });
  }
  await p.save();
  await logActivity({ project: p._id, type: 'handover', message: `Handover ${next.status.replace('_', ' ')}`, actor: req.user._id });
  await audit(req, { action: 'projects.handover_updated', module: 'projects', entityType: 'Project', entityId: p._id, summary: `Handover ${next.status} for ${p.code}` });
  ok(res, p.handover);
}

export async function handoverDefaults(_req, res) {
  ok(res, DEFAULT_HANDOVER_CHECKLIST.map((item) => ({ item, done: false })));
}

export { getProjectScope };
