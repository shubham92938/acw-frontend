import { z } from 'zod';
import { DESIGN_CATEGORIES, DESIGN_FLOORS, DOCUMENT_CATEGORIES } from '../constants/enums.js';
import { Design, FileMetadata, Project } from '../models/index.js';
import { assertProjectAccess, audit, generateNumber, logActivity, notifyUsers, scopeFilter } from '../services/core.js';
import { storeUploads } from '../services/files.js';
import { hasPermission } from '../constants/permissions.js';
import { AppError, forbidden, notFound } from '../utils/AppError.js';
import { assertObjectId, created, ok, paginate, parsePagination, searchFilter } from '../utils/http.js';

const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));

export const schemas = {
  create: z.object({
    project: z.string().regex(/^[a-f\d]{24}$/i, 'Select a project'),
    title: z.string().trim().min(2, 'Title is required').max(200),
    category: z.enum(DESIGN_CATEGORIES),
    floor: z.enum(DESIGN_FLOORS).optional(),
    description: opt(4000),
    notes: opt(4000),
    designer: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('')),
    scale: opt(40), sheetNumber: opt(40),
  }),
  update: z.object({
    title: z.string().trim().min(2).max(200).optional(), floor: z.enum(DESIGN_FLOORS).optional(), category: z.enum(DESIGN_CATEGORIES).optional(),
    description: opt(4000), designer: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('')), scale: opt(40), sheetNumber: opt(40),
  }),
  version: z.object({ notes: opt(4000), major: z.union([z.boolean(), z.enum(['true', 'false'])]).optional() }),
  action: z.object({
    action: z.enum(['submit', 'approve', 'reject', 'request_revision', 'archive', 'restore']),
    note: opt(2000),
  }),
  customerApproval: z.object({
    approved: z.boolean(),
    approverName: z.string().trim().min(2).max(160),
    method: z.enum(['in_person', 'whatsapp', 'email', 'phone', 'signed_document', 'other']),
    date: z.coerce.date(),
    note: opt(2000),
  }),
  revisionRequest: z.object({ note: z.string().trim().min(3).max(2000), source: z.enum(['internal', 'customer']).optional() }),
  document: z.object({
    project: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('')),
    customer: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('')),
    category: z.enum(DOCUMENT_CATEGORIES).optional(),
    title: opt(200), description: opt(1000), tags: opt(300),
  }),
};

const nextVersion = (current, major) => {
  if (!current) return 'v1.0';
  const [maj, min] = current.replace('v', '').split('.').map(Number);
  return major ? `v${maj + 1}.0` : `v${maj}.${min + 1}`;
};

async function loadDesign(req, id) {
  const d = await Design.findById(assertObjectId(id));
  if (!d) throw notFound('Design');
  await assertProjectAccess(req, d.project);
  return d;
}

const populateDesign = (q) => q
  .populate('project', 'name code customer manager')
  .populate('designer', 'name')
  .populate('versions.files', 'originalName mimeType size createdAt')
  .populate('versions.uploadedBy', 'name')
  .populate('approvals.by', 'name')
  .populate('revisionRequests.requestedBy', 'name');

export async function listDesigns(req, res) {
  let filter = { ...searchFilter(req.query.q, ['title', 'code', 'description']) };
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.floor) filter.floor = String(req.query.floor);
  if (req.query.status) filter.status = String(req.query.status);
  else filter.status = { $ne: 'archived' };
  filter = await scopeFilter(req, filter);
  const pg = parsePagination(req.query, { defaultLimit: 48 });
  const { items, meta } = await paginate(Design, filter, pg, {
    sort: { updatedAt: -1 },
    populate: [{ path: 'project', select: 'name code' }, { path: 'designer', select: 'name' }, { path: 'versions.files', select: 'originalName mimeType size' }],
  });
  const scoped = await scopeFilter(req, req.query.project ? { project: assertObjectId(req.query.project) } : {});
  const counts = await Design.aggregate([{ $match: scoped }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  ok(res, items.map((d) => {
    const cur = d.versions?.find((v) => v.version === d.currentVersion) || d.versions?.at(-1);
    return { ...d, versions: undefined, versionCount: d.versions?.length || 0, currentFiles: cur?.files || [] };
  }), { ...meta, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}

/** Floor-wise House Design Workspace for one project. */
export async function projectWorkspace(req, res) {
  const pid = assertObjectId(req.params.projectId);
  await assertProjectAccess(req, pid);
  const project = await Project.findById(pid).select('name code floors status customer').populate('customer', 'name').lean();
  if (!project) throw notFound('Project');
  const designs = await Design.find({ project: pid, status: { $ne: 'archived' } }).populate('designer', 'name').populate('versions.files', 'originalName mimeType size').sort({ floor: 1, category: 1, updatedAt: -1 }).lean();
  const byFloor = {};
  for (const f of DESIGN_FLOORS) byFloor[f] = [];
  for (const d of designs) {
    const cur = d.versions.find((v) => v.version === d.currentVersion) || d.versions.at(-1);
    byFloor[d.floor || 'not_applicable'].push({ ...d, versions: undefined, versionCount: d.versions.length, currentFiles: cur?.files || [], currentNotes: cur?.notes });
  }
  const summary = { total: designs.length };
  for (const d of designs) summary[d.status] = (summary[d.status] || 0) + 1;
  ok(res, { project, floors: byFloor, summary });
}

export async function getDesign(req, res) {
  const d = await loadDesign(req, req.params.id);
  const full = await populateDesign(Design.findById(d._id)).lean();
  ok(res, full);
}

export async function createDesign(req, res) {
  const pid = assertObjectId(req.body.project);
  await assertProjectAccess(req, pid);
  const project = await Project.findById(pid).select('name code manager').lean();
  if (!project) throw notFound('Project');
  if (!req.files?.length) throw new AppError(422, 'Upload at least one drawing file');
  const code = await generateNumber('DWG-');
  const files = await storeUploads(req.files, { module: 'designs', project: pid, category: req.body.category === 'render_3d' ? 'design' : 'house_plan', title: req.body.title, uploadedBy: req.user._id }, { kind: 'design' });
  const d = await Design.create({
    code, project: pid, title: req.body.title, category: req.body.category, floor: req.body.floor || 'not_applicable',
    description: req.body.description, designer: req.body.designer || req.user._id,
    status: 'draft', currentVersion: 'v1.0',
    sheetSpec: { scale: req.body.scale, sheetNumber: req.body.sheetNumber },
    versions: [{ version: 'v1.0', files: files.map((f) => f._id), notes: req.body.notes || 'Initial upload', status: 'draft', uploadedBy: req.user._id }],
    createdBy: req.user._id,
  });
  await FileMetadata.updateMany({ _id: { $in: files.map((f) => f._id) } }, { $set: { entityType: 'Design', entityId: d._id } });
  await logActivity({ project: pid, type: 'design', message: `Drawing “${d.title}” (${d.floor.replace('_', ' ')}) uploaded as v1.0`, actor: req.user._id, entityType: 'Design', entityId: d._id });
  await audit(req, { action: 'designs.created', module: 'designs', entityType: 'Design', entityId: d._id, summary: `Uploaded drawing ${d.code} · ${d.title} (${project.code})` });
  created(res, d);
}

export async function updateDesign(req, res) {
  const d = await loadDesign(req, req.params.id);
  if (d.status === 'approved' && (req.body.category || req.body.floor)) throw new AppError(400, 'Approved drawings cannot be re-classified. Upload a new version instead.');
  const { scale, sheetNumber, designer, ...rest } = req.body;
  Object.assign(d, rest);
  if (designer !== undefined) d.designer = designer || undefined;
  if (scale !== undefined || sheetNumber !== undefined) d.sheetSpec = { ...(d.sheetSpec?.toObject?.() || {}), ...(scale !== undefined ? { scale } : {}), ...(sheetNumber !== undefined ? { sheetNumber } : {}) };
  await d.save();
  await audit(req, { action: 'designs.updated', module: 'designs', entityType: 'Design', entityId: d._id, summary: `Updated drawing details ${d.code}` });
  ok(res, d);
}

/** Uploads a new version. Never overwrites earlier (incl. approved) versions. */
export async function addVersion(req, res) {
  const d = await loadDesign(req, req.params.id);
  if (d.status === 'archived') throw new AppError(400, 'Restore the drawing before adding versions');
  if (!req.files?.length) throw new AppError(422, 'Upload at least one file for the new version');
  const major = req.body.major === true || req.body.major === 'true';
  const version = nextVersion(d.currentVersion, major);
  const files = await storeUploads(req.files, { module: 'designs', project: d.project, category: 'house_plan', title: `${d.title} ${version}`, entityType: 'Design', entityId: d._id, uploadedBy: req.user._id }, { kind: 'design' });
  const prev = d.versions.find((v) => v.version === d.currentVersion);
  if (prev && prev.status !== 'approved') { prev.status = 'archived'; prev.supersededAt = new Date(); }
  else if (prev) prev.supersededAt = new Date();
  d.versions.push({ version, files: files.map((f) => f._id), notes: req.body.notes, status: 'draft', uploadedBy: req.user._id });
  d.currentVersion = version;
  d.status = 'draft';
  for (const rr of d.revisionRequests) if (!rr.resolvedInVersion) rr.resolvedInVersion = version;
  await d.save();
  await logActivity({ project: d.project, type: 'design', message: `${d.title}: new version ${version} uploaded`, actor: req.user._id, entityType: 'Design', entityId: d._id });
  await audit(req, { action: 'designs.version_added', module: 'designs', entityType: 'Design', entityId: d._id, summary: `Uploaded ${version} of ${d.code}` });
  created(res, d);
}

/** Workflow: Draft → Under Review → Approved / Rejected / Revision Requested; Archive / Restore. */
export async function designAction(req, res) {
  const d = await loadDesign(req, req.params.id);
  const { action, note } = req.body;
  const cur = d.versions.find((v) => v.version === d.currentVersion);
  const needsApprove = ['approve', 'reject', 'request_revision'].includes(action);
  if (needsApprove && !hasPermission(req.user, 'designs:approve')) throw forbidden('Approving drawings requires design approval permission');
  if (action === 'archive' && !hasPermission(req.user, 'designs:delete')) throw forbidden('Archiving drawings requires delete permission');
  const transitions = {
    submit: { from: ['draft', 'revision_requested', 'rejected'], to: 'under_review', log: 'submitted' },
    approve: { from: ['under_review'], to: 'approved', log: 'approved' },
    reject: { from: ['under_review'], to: 'rejected', log: 'rejected' },
    request_revision: { from: ['under_review', 'approved'], to: 'revision_requested', log: 'revision_requested' },
    archive: { from: ['draft', 'under_review', 'approved', 'rejected', 'revision_requested'], to: 'archived', log: 'archived' },
    restore: { from: ['archived'], to: 'draft', log: 'submitted' },
  };
  const t = transitions[action];
  if (!t.from.includes(d.status)) throw new AppError(400, `Cannot ${action.replace('_', ' ')} a drawing that is ${d.status.replace('_', ' ')}`, undefined, 'INVALID_TRANSITION');
  if (['reject', 'request_revision'].includes(action) && !note) throw new AppError(422, 'Please add a note explaining what needs to change');
  d.status = t.to;
  if (cur && action !== 'archive' && action !== 'restore') cur.status = t.to;
  if (action === 'approve') d.approvedVersion = d.currentVersion;
  if (action === 'archive') d.archivedAt = new Date();
  if (action === 'restore') d.archivedAt = undefined;
  if (action === 'request_revision') d.revisionRequests.push({ requestedBy: req.user._id, note, source: 'internal' });
  d.approvals.push({ version: d.currentVersion, action: action === 'restore' ? 'submitted' : t.log, by: req.user._id, note });
  await d.save();
  const project = await Project.findById(d.project).select('manager name').lean();
  if (action === 'submit') await notifyUsers([project?.manager], { type: 'approval', title: `Drawing ready for review: ${d.title}`, message: `${project?.name} · ${d.currentVersion}`, link: `/designs/${d._id}`, priority: 'high' });
  if (['approve', 'reject', 'request_revision'].includes(action)) await notifyUsers([d.designer, d.createdBy].filter((u) => String(u) !== String(req.user._id)), { type: 'design_revision', title: `${d.title} ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'needs revision'}`, message: note || d.currentVersion, link: `/designs/${d._id}` });
  await logActivity({ project: d.project, type: 'design', message: `${d.title} ${d.currentVersion}: ${t.to.replace('_', ' ')}${note ? ` — ${note}` : ''}`, actor: req.user._id, entityType: 'Design', entityId: d._id });
  await audit(req, { action: `designs.${action}`, module: 'designs', entityType: 'Design', entityId: d._id, summary: `${action.replace('_', ' ')} ${d.code} ${d.currentVersion}`, changes: { status: t.to, note } });
  ok(res, d);
}

/** Records the customer's approval (recorded by staff — customers have no login). */
export async function recordCustomerApproval(req, res) {
  const d = await loadDesign(req, req.params.id);
  if (!hasPermission(req.user, 'designs:approve')) throw forbidden();
  let document;
  if (req.file) {
    const [f] = await storeUploads([req.file], { module: 'designs', project: d.project, category: 'design', title: `Customer approval ${d.code} ${d.currentVersion}`, entityType: 'Design', entityId: d._id, uploadedBy: req.user._id }, { kind: 'document' });
    document = f._id;
  }
  const b = schemas.customerApproval.parse({ ...req.body, approved: req.body.approved === true || req.body.approved === 'true' });
  d.approvals.push({
    version: d.currentVersion, action: b.approved ? 'customer_approved' : 'customer_rejected', by: req.user._id, note: b.note,
    customerApproval: { approverName: b.approverName, method: b.method, date: b.date, document },
  });
  if (!b.approved) {
    d.status = 'revision_requested';
    d.revisionRequests.push({ requestedBy: req.user._id, note: b.note || 'Customer requested changes', source: 'customer' });
  }
  await d.save();
  await logActivity({ project: d.project, type: 'design', message: `Customer ${b.approved ? 'approved' : 'requested changes to'} ${d.title} ${d.currentVersion} (${b.method.replace('_', ' ')})`, actor: req.user._id, entityType: 'Design', entityId: d._id });
  await audit(req, { action: b.approved ? 'designs.customer_approved' : 'designs.customer_rejected', module: 'designs', entityType: 'Design', entityId: d._id, summary: `Recorded customer ${b.approved ? 'approval' : 'rejection'} of ${d.code} ${d.currentVersion} by ${b.approverName}` });
  ok(res, d);
}

export async function addRevisionRequest(req, res) {
  const d = await loadDesign(req, req.params.id);
  d.revisionRequests.push({ requestedBy: req.user._id, note: req.body.note, source: req.body.source || 'internal' });
  if (['draft', 'under_review', 'approved'].includes(d.status) && hasPermission(req.user, 'designs:approve')) {
    d.status = 'revision_requested';
    d.approvals.push({ version: d.currentVersion, action: 'revision_requested', by: req.user._id, note: req.body.note });
  }
  await d.save();
  await notifyUsers([d.designer].filter((u) => String(u) !== String(req.user._id)), { type: 'design_revision', title: `Revision requested: ${d.title}`, message: req.body.note, link: `/designs/${d._id}` });
  await audit(req, { action: 'designs.revision_requested', module: 'designs', entityType: 'Design', entityId: d._id, summary: `Revision requested on ${d.code}` });
  created(res, d);
}

// ---------------- Document centre ----------------
export async function listDocuments(req, res) {
  let filter = { archivedAt: null, ...searchFilter(req.query.q, ['originalName', 'title', 'tags']) };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.customer) filter.customer = assertObjectId(req.query.customer);
  if (req.query.module) filter.module = String(req.query.module);
  filter.module = filter.module || { $nin: ['settings', 'backups'] };
  const scope = await scopeFilter(req, {});
  if (scope.project) filter = { ...filter, $and: [{ $or: [{ project: scope.project }, { uploadedBy: req.user._id }] }] };
  const pg = parsePagination(req.query, { defaultLimit: 30 });
  const { items, meta } = await paginate(FileMetadata, filter, pg, { sort: { createdAt: -1 }, populate: [{ path: 'project', select: 'name code' }, { path: 'customer', select: 'name code' }, { path: 'uploadedBy', select: 'name' }], select: '-storageKey -checksum' });
  const counts = await FileMetadata.aggregate([{ $match: { archivedAt: null, module: { $nin: ['settings', 'backups'] } } }, { $group: { _id: '$category', n: { $sum: 1 }, size: { $sum: '$size' } } }]);
  ok(res, items, { ...meta, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])), totalSize: counts.reduce((s, c) => s + c.size, 0) });
}

export async function uploadDocuments(req, res) {
  if (!req.files?.length) throw new AppError(422, 'Choose at least one file');
  const project = req.body.project ? assertObjectId(req.body.project) : undefined;
  if (project) await assertProjectAccess(req, project);
  let customer = req.body.customer ? assertObjectId(req.body.customer) : undefined;
  if (project && !customer) customer = (await Project.findById(project).select('customer').lean())?.customer;
  const files = await storeUploads(req.files, {
    module: 'documents', project, customer, category: req.body.category || 'other', title: req.body.title, description: req.body.description,
    tags: req.body.tags ? String(req.body.tags).split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10) : [], uploadedBy: req.user._id,
  }, { kind: 'any' });
  if (project) await logActivity({ project, type: 'document', message: `${files.length} document(s) uploaded`, actor: req.user._id });
  await audit(req, { action: 'documents.uploaded', module: 'documents', summary: `Uploaded ${files.map((f) => f.originalName).join(', ')}` });
  created(res, files.map((f) => ({ _id: f._id, originalName: f.originalName, mimeType: f.mimeType, size: f.size, category: f.category })));
}

export async function archiveDocument(req, res) {
  const f = await FileMetadata.findById(assertObjectId(req.params.id));
  if (!f || f.archivedAt) throw notFound('Document');
  if (f.project) await assertProjectAccess(req, f.project);
  if (['designs', 'invoices', 'payments'].includes(f.module)) throw new AppError(400, 'This file belongs to a controlled record (drawing / financial) and cannot be removed here');
  f.archivedAt = new Date();
  await f.save();
  await audit(req, { action: 'documents.archived', module: 'documents', entityType: 'FileMetadata', entityId: f._id, summary: `Archived document ${f.originalName}` });
  ok(res, { archived: true });
}
