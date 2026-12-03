import { z } from 'zod';
import { MATERIAL_CATEGORIES } from '../constants/enums.js';
import { Material, MaterialSupply, Project, ProjectMaterialPlan, Supplier } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { assertProjectAccess, audit, generateNumber, logActivity, scopeFilter } from '../services/core.js';
import { storeUploads } from '../services/files.js';
import { hasPermission } from '../constants/permissions.js';
import { AppError, forbidden, notFound } from '../utils/AppError.js';
import { assertObjectId, created, dateRangeFilter, ok, paginate, parsePagination, searchFilter, sendCsv } from '../utils/http.js';
import { multiplyQtyRate, toMilli, toPaise } from '../utils/money.js';

/*
 * NOTE: This module is deliberately NOT inventory. There is no stock, warehouse,
 * stock in/out, reorder level, valuation, transfer or adjustment. It manages
 * (1) a catalogue with editable rates, (2) per-project planned quantities with
 * locked rate snapshots and (3) actual material supplied to the site.
 */

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const num = z.union([z.string(), z.number()]);

export const schemas = {
  material: z.object({
    name: z.string().trim().min(2, 'Material name is required').max(200),
    category: z.enum(MATERIAL_CATEGORIES),
    description: opt(2000), brand: opt(120), grade: opt(120),
    unit: z.string().trim().min(1, 'Unit is required').max(40),
    currentRate: num,
    preferredSupplier: objectId.optional().or(z.literal('')),
    status: z.enum(['active', 'inactive']).optional(),
    notes: opt(2000),
    showOnPublicSite: z.boolean().optional(),
    publicIndicativePrice: num.optional().or(z.literal('')),
  }),
  rate: z.object({ rate: num, note: opt(500), effectiveDate: z.coerce.date().optional() }),
  supplier: z.object({
    name: z.string().trim().min(2).max(200), contactPerson: opt(120), phone: opt(20), email: z.string().trim().email().optional().or(z.literal('')),
    address: opt(400), gstin: opt(15), notes: opt(1000), status: z.enum(['active', 'inactive']).optional(),
  }),
  planItems: z.object({
    items: z.array(z.object({
      material: objectId,
      plannedQty: num,
      projectRate: num.optional().or(z.literal('')),
      notes: opt(1000),
    })).min(1).max(200),
  }),
  planUpdate: z.object({ plannedQty: num.optional(), projectRate: num.optional(), notes: opt(1000), reason: z.string().trim().min(3, 'A reason is required for plan changes').max(500) }),
  supply: z.object({
    project: objectId,
    material: objectId,
    type: z.enum(['delivery', 'return', 'correction']).optional(),
    quantity: num,
    rate: num.optional().or(z.literal('')),
    transportCharge: num.optional().or(z.literal('')),
    supplyDate: z.coerce.date(),
    supplier: objectId.optional().or(z.literal('')),
    supplierName: opt(200),
    challanNumber: opt(80),
    deliveryNotes: opt(2000),
    correctionReason: opt(1000),
    billingStatus: z.enum(['unbilled', 'not_billable']).optional(),
  }),
};

// ---------------- Catalogue ----------------
export async function listMaterials(req, res) {
  const filter = { ...searchFilter(req.query.q, ['name', 'code', 'brand', 'grade']) };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.format === 'csv') {
    const rows = await Material.find(filter).sort({ category: 1, name: 1 }).lean();
    return sendCsv(res, 'acw-material-catalogue.csv', rows, [
      { label: 'Code', value: 'code' }, { label: 'Material', value: 'name' }, { label: 'Category', value: 'category' }, { label: 'Brand', value: 'brand' },
      { label: 'Grade', value: 'grade' }, { label: 'Unit', value: 'unit' }, { label: 'Current rate (INR)', value: (r) => (r.currentRate / 100).toFixed(2) },
      { label: 'Rate updated', value: 'rateUpdatedAt' }, { label: 'Status', value: 'status' },
    ]);
  }
  const pg = parsePagination(req.query, { defaultLimit: 50, maxLimit: 300 });
  const { items, meta } = await paginate(Material, filter, pg, { sort: { category: 1, name: 1 }, populate: { path: 'preferredSupplier', select: 'name' }, select: '-rateHistory' });
  const counts = await Material.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }]);
  ok(res, items, { ...meta, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}

export async function materialOptions(_req, res) {
  ok(res, await Material.find({ status: 'active' }).select('code name category unit currentRate brand grade').sort({ name: 1 }).lean());
}

export async function getMaterial(req, res) {
  const m = await Material.findById(assertObjectId(req.params.id)).populate('preferredSupplier', 'name phone').populate('rateHistory.updatedBy', 'name').lean();
  if (!m) throw notFound('Material');
  const projectFilter = await scopeFilter(req, { material: m._id });
  const [usage, recentSupplies] = await Promise.all([
    MaterialSupply.aggregate([{ $match: projectFilter }, { $group: { _id: '$project', qty: { $sum: '$qtyMilli' }, amount: { $sum: '$amount' } } }, { $lookup: { from: 'projects', localField: '_id', foreignField: '_id', as: 'project' } }, { $unwind: '$project' }, { $project: { qty: 1, amount: 1, 'project.name': 1, 'project.code': 1 } }]),
    MaterialSupply.find(projectFilter).sort({ supplyDate: -1 }).limit(10).populate('project', 'name code').lean(),
  ]);
  ok(res, { ...m, usage, recentSupplies });
}

function materialMoney(body) {
  const out = { ...body };
  if (body.currentRate !== undefined) out.currentRate = toPaise(body.currentRate, { field: 'Rate' });
  if (body.publicIndicativePrice !== undefined) out.publicIndicativePrice = body.publicIndicativePrice === '' ? undefined : toPaise(body.publicIndicativePrice, { field: 'Indicative price' });
  if (out.preferredSupplier === '') out.preferredSupplier = undefined;
  return out;
}

export async function createMaterial(req, res) {
  const data = materialMoney(req.body);
  const code = await generateNumber('MAT-', { padding: 4 });
  const m = await Material.create({ ...data, code, rateUpdatedAt: new Date(), rateHistory: [{ previousRate: null, newRate: data.currentRate, note: 'Initial rate', updatedBy: req.user._id }], createdBy: req.user._id });
  await audit(req, { action: 'materials.created', module: 'materials', entityType: 'Material', entityId: m._id, summary: `Added material ${m.code} · ${m.name}` });
  created(res, m);
}

export async function updateMaterial(req, res) {
  const m = await Material.findById(assertObjectId(req.params.id));
  if (!m) throw notFound('Material');
  const { currentRate, ...rest } = materialMoney(req.body);
  Object.assign(m, rest);
  if (currentRate !== undefined && currentRate !== m.currentRate) {
    m.rateHistory.push({ previousRate: m.currentRate, newRate: currentRate, note: 'Updated with material details', updatedBy: req.user._id });
    m.currentRate = currentRate;
    m.rateUpdatedAt = new Date();
  }
  await m.save();
  await audit(req, { action: 'materials.updated', module: 'materials', entityType: 'Material', entityId: m._id, summary: `Updated material ${m.code}` });
  ok(res, m);
}

/** Updating the catalogue rate never changes saved project plans, estimates or invoices (they hold snapshots). */
export async function updateRate(req, res) {
  const m = await Material.findById(assertObjectId(req.params.id));
  if (!m) throw notFound('Material');
  const newRate = toPaise(req.body.rate, { field: 'Rate' });
  if (newRate === m.currentRate) throw new AppError(400, 'The new rate is the same as the current rate');
  m.rateHistory.push({ previousRate: m.currentRate, newRate, note: req.body.note, effectiveDate: req.body.effectiveDate || new Date(), updatedBy: req.user._id });
  const prev = m.currentRate;
  m.currentRate = newRate;
  m.rateUpdatedAt = new Date();
  await m.save();
  await audit(req, { action: 'materials.rate_updated', module: 'materials', entityType: 'Material', entityId: m._id, summary: `Rate of ${m.name} changed`, changes: { from: prev, to: newRate, note: req.body.note } });
  ok(res, m);
}

export async function uploadMaterialImage(req, res) {
  const m = await Material.findById(assertObjectId(req.params.id));
  if (!m) throw notFound('Material');
  if (!req.file) throw new AppError(422, 'Choose an image');
  const [f] = await storeUploads([req.file], { module: 'materials', entityType: 'Material', entityId: m._id, category: 'reference', visibility: 'public', uploadedBy: req.user._id }, { kind: 'image' });
  m.image = f._id;
  await m.save();
  ok(res, m);
}

// ---------------- Suppliers ----------------
export async function listSuppliers(req, res) {
  const filter = searchFilter(req.query.q, ['name', 'contactPerson', 'phone']);
  ok(res, await Supplier.find(filter).sort({ name: 1 }).limit(500).lean());
}
export async function createSupplier(req, res) {
  const s = await Supplier.create({ ...req.body, email: req.body.email || undefined, createdBy: req.user._id });
  await audit(req, { action: 'suppliers.created', module: 'materials', entityType: 'Supplier', entityId: s._id, summary: `Added supplier ${s.name}` });
  created(res, s);
}
export async function updateSupplier(req, res) {
  const s = await Supplier.findByIdAndUpdate(assertObjectId(req.params.id), { ...req.body, email: req.body.email || undefined }, { returnDocument: 'after', runValidators: true });
  if (!s) throw notFound('Supplier');
  await audit(req, { action: 'suppliers.updated', module: 'materials', entityType: 'Supplier', entityId: s._id, summary: `Updated supplier ${s.name}` });
  ok(res, s);
}

// ---------------- Project material plan ----------------
/**
 * Planned vs supplied comparison. remaining = planned − supplied (net of returns
 * and corrections). Negative remaining means over-supply and is flagged.
 */
export async function buildComparison(projectId) {
  const [plans, supplies] = await Promise.all([
    ProjectMaterialPlan.find({ project: projectId, status: 'active' }).populate('material', 'currentRate name unit code category').lean(),
    MaterialSupply.aggregate([
      { $match: { project: projectId } },
      { $group: { _id: '$material', qtyMilli: { $sum: '$qtyMilli' }, amount: { $sum: '$amount' }, transport: { $sum: '$transportCharge' }, deliveries: { $sum: { $cond: [{ $eq: ['$type', 'delivery'] }, 1, 0] } }, lastDate: { $max: '$supplyDate' }, unbilledAmount: { $sum: { $cond: [{ $eq: ['$billingStatus', 'unbilled'] }, '$amount', 0] } } } },
    ]),
  ]);
  const rows = [];
  const seen = new Set();
  for (const p of plans) {
    const key = String(p.material?._id || p.material);
    seen.add(key);
    const s = supplies.find((x) => String(x._id) === key) || { qtyMilli: 0, amount: 0, transport: 0, deliveries: 0, unbilledAmount: 0 };
    const plannedValue = multiplyQtyRate(p.plannedQtyMilli, p.projectRate);
    const remaining = p.plannedQtyMilli - s.qtyMilli;
    rows.push({
      planItem: p._id, material: p.material?._id, materialSnapshot: p.materialSnapshot, unit: p.materialSnapshot?.unit,
      plannedQtyMilli: p.plannedQtyMilli, projectRate: p.projectRate, plannedValue,
      catalogueRateAtPlanning: p.catalogueRateAtPlanning, currentCatalogueRate: p.material?.currentRate,
      suppliedQtyMilli: s.qtyMilli, suppliedValue: s.amount, transport: s.transport, deliveries: s.deliveries, lastSupplyDate: s.lastDate,
      remainingQtyMilli: remaining, overSupplied: remaining < 0, unbilledAmount: s.unbilledAmount,
      progressPercent: p.plannedQtyMilli ? Math.round((s.qtyMilli / p.plannedQtyMilli) * 100) : 0,
      notes: p.notes,
    });
  }
  // Supplied materials that were never planned
  const unplannedIds = supplies.filter((s) => !seen.has(String(s._id))).map((s) => s._id);
  if (unplannedIds.length) {
    const mats = await Material.find({ _id: { $in: unplannedIds } }).select('code name category unit brand currentRate').lean();
    for (const m of mats) {
      const s = supplies.find((x) => String(x._id) === String(m._id));
      rows.push({
        planItem: null, material: m._id, materialSnapshot: { code: m.code, name: m.name, category: m.category, unit: m.unit, brand: m.brand }, unit: m.unit,
        plannedQtyMilli: 0, projectRate: 0, plannedValue: 0, currentCatalogueRate: m.currentRate, suppliedQtyMilli: s.qtyMilli, suppliedValue: s.amount,
        transport: s.transport, deliveries: s.deliveries, lastSupplyDate: s.lastDate, remainingQtyMilli: -s.qtyMilli, overSupplied: true, unplanned: true, unbilledAmount: s.unbilledAmount, progressPercent: null,
      });
    }
  }
  const totals = rows.reduce((t, r) => ({
    plannedValue: t.plannedValue + r.plannedValue, suppliedValue: t.suppliedValue + r.suppliedValue, transport: t.transport + r.transport, unbilledAmount: t.unbilledAmount + r.unbilledAmount,
  }), { plannedValue: 0, suppliedValue: 0, transport: 0, unbilledAmount: 0 });
  totals.variance = totals.suppliedValue - totals.plannedValue;
  totals.overSuppliedItems = rows.filter((r) => r.overSupplied).length;
  return { rows, totals };
}

export async function getProjectPlan(req, res) {
  const pid = assertObjectId(req.params.projectId);
  await assertProjectAccess(req, pid);
  const project = await Project.findById(pid).select('name code materialPlanStatus materialPlanFinalizedAt customer').populate('materialPlanFinalizedBy', 'name').lean();
  if (!project) throw notFound('Project');
  const comparison = await buildComparison(pid);
  const history = await ProjectMaterialPlan.find({ project: pid }).select('materialSnapshot history status').populate('history.by', 'name').lean();
  ok(res, { project, ...comparison, history: history.flatMap((h) => h.history.map((e) => ({ ...e, material: h.materialSnapshot?.name, status: h.status }))).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 100) });
}

export async function addPlanItems(req, res) {
  const pid = assertObjectId(req.params.projectId);
  await assertProjectAccess(req, pid);
  const project = await Project.findById(pid).select('code materialPlanStatus').lean();
  if (!project) throw notFound('Project');
  if (project.materialPlanStatus === 'finalized' && !hasPermission(req.user, 'materialPlans:approve')) throw forbidden('The material plan is finalised. Ask a project manager to reopen it.');
  const out = await withTransaction(async (session) => {
    const created = [];
    for (const item of req.body.items) {
      const m = await Material.findById(item.material).session(session).lean();
      if (!m) throw notFound('Material');
      if (await ProjectMaterialPlan.exists({ project: pid, material: m._id, status: 'active' }).session(session)) throw new AppError(409, `${m.name} is already in this plan. Edit the existing line instead.`, undefined, 'CONFLICT');
      const override = item.projectRate !== undefined && item.projectRate !== '';
      const projectRate = override ? toPaise(item.projectRate, { field: `${m.name} rate` }) : m.currentRate;
      const [doc] = await ProjectMaterialPlan.create([{
        project: pid, material: m._id,
        materialSnapshot: { code: m.code, name: m.name, category: m.category, brand: m.brand, grade: m.grade, unit: m.unit },
        plannedQtyMilli: toMilli(item.plannedQty, { field: `${m.name} quantity` }),
        projectRate, catalogueRateAtPlanning: m.currentRate, rateSource: override && projectRate !== m.currentRate ? 'override' : 'catalogue',
        notes: item.notes, createdBy: req.user._id,
        history: [{ by: req.user._id, action: 'added', changes: { plannedQtyMilli: toMilli(item.plannedQty), projectRate } }],
      }], { session });
      created.push(doc);
    }
    return created;
  });
  await logActivity({ project: pid, type: 'materials', message: `${out.length} material line(s) added to plan`, actor: req.user._id });
  await audit(req, { action: 'materialPlans.items_added', module: 'materialPlans', entityType: 'Project', entityId: pid, summary: `Added ${out.length} material(s) to ${project.code} plan` });
  created(res, out);
}

export async function updatePlanItem(req, res) {
  const item = await ProjectMaterialPlan.findById(assertObjectId(req.params.itemId));
  if (!item || item.status !== 'active') throw notFound('Plan item');
  await assertProjectAccess(req, item.project);
  const project = await Project.findById(item.project).select('code materialPlanStatus').lean();
  if (project.materialPlanStatus === 'finalized' && !hasPermission(req.user, 'materialPlans:approve')) throw forbidden('The material plan is finalised');
  const before = { plannedQtyMilli: item.plannedQtyMilli, projectRate: item.projectRate };
  if (req.body.plannedQty !== undefined) item.plannedQtyMilli = toMilli(req.body.plannedQty, { field: 'Quantity' });
  if (req.body.projectRate !== undefined) { item.projectRate = toPaise(req.body.projectRate, { field: 'Rate' }); item.rateSource = 'override'; }
  if (req.body.notes !== undefined) item.notes = req.body.notes;
  item.history.push({ by: req.user._id, action: 'updated', note: req.body.reason, changes: { before, after: { plannedQtyMilli: item.plannedQtyMilli, projectRate: item.projectRate } } });
  await item.save();
  await audit(req, { action: 'materialPlans.item_updated', module: 'materialPlans', entityType: 'ProjectMaterialPlan', entityId: item._id, summary: `Updated ${item.materialSnapshot.name} in ${project.code} plan — ${req.body.reason}`, changes: { before, after: { plannedQtyMilli: item.plannedQtyMilli, projectRate: item.projectRate } } });
  ok(res, item);
}

export async function removePlanItem(req, res) {
  const item = await ProjectMaterialPlan.findById(assertObjectId(req.params.itemId));
  if (!item || item.status !== 'active') throw notFound('Plan item');
  await assertProjectAccess(req, item.project);
  if (await MaterialSupply.exists({ project: item.project, material: item.material })) throw new AppError(409, 'Material has supply records and cannot be removed from the plan. Set its planned quantity instead.');
  item.status = 'cancelled';
  item.history.push({ by: req.user._id, action: 'removed', note: req.body?.reason });
  await item.save();
  await audit(req, { action: 'materialPlans.item_removed', module: 'materialPlans', entityType: 'ProjectMaterialPlan', entityId: item._id, summary: `Removed ${item.materialSnapshot.name} from plan` });
  ok(res, { removed: true });
}

export async function setPlanStatus(req, res) {
  const pid = assertObjectId(req.params.projectId);
  await assertProjectAccess(req, pid);
  const p = await Project.findById(pid);
  if (!p) throw notFound('Project');
  const finalize = req.body?.status === 'finalized';
  if (finalize && !(await ProjectMaterialPlan.exists({ project: pid, status: 'active' }))) throw new AppError(400, 'Add materials before finalising the plan');
  p.materialPlanStatus = finalize ? 'finalized' : 'draft';
  p.materialPlanFinalizedAt = finalize ? new Date() : undefined;
  p.materialPlanFinalizedBy = finalize ? req.user._id : undefined;
  await p.save();
  await logActivity({ project: pid, type: 'materials', message: `Material plan ${finalize ? 'finalised' : 'reopened for editing'}`, actor: req.user._id });
  await audit(req, { action: finalize ? 'materialPlans.finalized' : 'materialPlans.reopened', module: 'materialPlans', entityType: 'Project', entityId: pid, summary: `Material plan ${finalize ? 'finalised' : 'reopened'} for ${p.code}` });
  ok(res, { materialPlanStatus: p.materialPlanStatus });
}

// ---------------- Actual supply ----------------
export async function listSupplies(req, res) {
  let filter = { ...dateRangeFilter('supplyDate', req.query.from, req.query.to), ...searchFilter(req.query.q, ['code', 'challanNumber', 'supplierName', 'materialSnapshot.name']) };
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.material) filter.material = assertObjectId(req.query.material);
  if (req.query.type) filter.type = String(req.query.type);
  if (req.query.billingStatus) filter.billingStatus = String(req.query.billingStatus);
  filter = await scopeFilter(req, filter);
  if (req.query.format === 'csv') {
    const rows = await MaterialSupply.find(filter).sort({ supplyDate: -1 }).populate('project', 'name code').limit(10000).lean();
    return sendCsv(res, 'acw-material-supply.csv', rows, [
      { label: 'Ref', value: 'code' }, { label: 'Date', value: 'supplyDate' }, { label: 'Project', value: (r) => r.project?.name }, { label: 'Material', value: (r) => r.materialSnapshot?.name },
      { label: 'Type', value: 'type' }, { label: 'Quantity', value: (r) => r.qtyMilli / 1000 }, { label: 'Unit', value: (r) => r.materialSnapshot?.unit }, { label: 'Rate (INR)', value: (r) => (r.rate / 100).toFixed(2) },
      { label: 'Amount (INR)', value: (r) => (r.amount / 100).toFixed(2) }, { label: 'Transport (INR)', value: (r) => (r.transportCharge / 100).toFixed(2) }, { label: 'Supplier', value: 'supplierName' }, { label: 'Challan', value: 'challanNumber' }, { label: 'Billing', value: 'billingStatus' },
    ]);
  }
  const pg = parsePagination(req.query, { defaultLimit: 30 });
  const { items, meta } = await paginate(MaterialSupply, filter, pg, { sort: { supplyDate: -1, createdAt: -1 }, populate: [{ path: 'project', select: 'name code' }, { path: 'recordedBy', select: 'name' }, { path: 'invoice', select: 'number' }] });
  const agg = await MaterialSupply.aggregate([{ $match: filter }, { $group: { _id: null, amount: { $sum: '$amount' }, transport: { $sum: '$transportCharge' }, count: { $sum: 1 }, unbilled: { $sum: { $cond: [{ $eq: ['$billingStatus', 'unbilled'] }, '$amount', 0] } } } }]);
  ok(res, items, { ...meta, summary: agg[0] || { amount: 0, transport: 0, count: 0, unbilled: 0 } });
}

export async function getSupply(req, res) {
  const s = await MaterialSupply.findById(assertObjectId(req.params.id)).populate('project', 'name code siteAddress').populate('recordedBy', 'name').populate('verifiedBy', 'name').populate('documents', 'originalName mimeType size').populate('invoice', 'number status').populate('supplier', 'name phone').lean();
  if (!s) throw notFound('Supply record');
  await assertProjectAccess(req, s.project._id);
  ok(res, s);
}

export async function recordSupply(req, res) {
  const raw = { ...req.body };
  const b = schemas.supply.parse(raw);
  const pid = assertObjectId(b.project);
  await assertProjectAccess(req, pid);
  const [project, material] = await Promise.all([Project.findById(pid).select('code name status').lean(), Material.findById(b.material).lean()]);
  if (!project) throw notFound('Project');
  if (!material) throw notFound('Material');
  if (['cancelled', 'handed_over'].includes(project.status)) throw new AppError(400, `Cannot record supply on a ${project.status.replace('_', ' ')} project`);
  const type = b.type || 'delivery';
  if (type === 'correction' && !b.correctionReason) throw new AppError(422, 'A reason is required for corrections');
  if (b.supplyDate > new Date(Date.now() + 86400_000)) throw new AppError(422, 'Supply date cannot be in the future');
  const plan = await ProjectMaterialPlan.findOne({ project: pid, material: material._id, status: 'active' }).lean();
  const rate = b.rate !== undefined && b.rate !== '' ? toPaise(b.rate, { field: 'Rate' }) : (plan?.projectRate ?? material.currentRate);
  let qty = toMilli(b.quantity, { field: 'Quantity', allowNegative: type === 'correction' });
  if (type === 'return') qty = -Math.abs(qty);
  if (type === 'return') {
    const supplied = await MaterialSupply.aggregate([{ $match: { project: pid, material: material._id } }, { $group: { _id: null, q: { $sum: '$qtyMilli' } } }]);
    if ((supplied[0]?.q || 0) + qty < 0) throw new AppError(422, 'Return quantity exceeds the quantity supplied to this project');
  }
  const transport = b.transportCharge !== undefined && b.transportCharge !== '' ? toPaise(b.transportCharge, { field: 'Transport charge' }) : 0;
  const code = await generateNumber('SUP-', { padding: 4 });
  const docs = req.files?.length ? await storeUploads(req.files, { module: 'supplies', project: pid, category: 'other', title: `Challan ${b.challanNumber || code}`, uploadedBy: req.user._id }, { kind: 'document' }) : [];
  const s = await MaterialSupply.create({
    code, project: pid, planItem: plan?._id, material: material._id,
    materialSnapshot: { code: material.code, name: material.name, category: material.category, brand: material.brand, unit: material.unit },
    type, qtyMilli: qty, rate, transportCharge: transport, amount: multiplyQtyRate(qty, rate), supplyDate: b.supplyDate,
    supplier: b.supplier || undefined, supplierName: b.supplierName || (b.supplier ? (await Supplier.findById(b.supplier).lean())?.name : undefined),
    challanNumber: b.challanNumber, deliveryNotes: b.deliveryNotes, correctionReason: b.correctionReason,
    documents: docs.map((d) => d._id), billingStatus: b.billingStatus || 'unbilled', recordedBy: req.user._id, verifiedBy: req.user._id,
  });
  await logActivity({ project: pid, type: 'materials', message: `${type === 'delivery' ? 'Delivered' : type === 'return' ? 'Returned' : 'Corrected'}: ${Math.abs(qty) / 1000} ${material.unit} ${material.name}${b.challanNumber ? ` (challan ${b.challanNumber})` : ''}`, actor: req.user._id, entityType: 'MaterialSupply', entityId: s._id });
  await audit(req, { action: `materialSupplies.${type}`, module: 'materialSupplies', entityType: 'MaterialSupply', entityId: s._id, summary: `${code}: ${qty / 1000} ${material.unit} ${material.name} for ${project.code}` });
  created(res, { ...s.toObject(), unplanned: !plan });
}

/** Supply records are corrected through correction entries; an invoiced record is immutable. */
export async function updateSupplyMeta(req, res) {
  const s = await MaterialSupply.findById(assertObjectId(req.params.id));
  if (!s) throw notFound('Supply record');
  await assertProjectAccess(req, s.project);
  const allowed = ['challanNumber', 'deliveryNotes', 'supplierName', 'billingStatus'];
  if (s.billingStatus === 'invoiced') throw new AppError(400, 'This supply has been invoiced and can no longer be edited. Record a correction instead.');
  const before = {};
  for (const k of allowed) if (req.body[k] !== undefined) {
    if (k === 'billingStatus' && !['unbilled', 'not_billable'].includes(req.body[k])) continue;
    before[k] = s[k]; s[k] = req.body[k];
  }
  await s.save();
  await audit(req, { action: 'materialSupplies.updated', module: 'materialSupplies', entityType: 'MaterialSupply', entityId: s._id, summary: `Updated details of ${s.code}`, changes: { before } });
  ok(res, s);
}

export async function materialComparisonReport(req, res) {
  const filter = await scopeFilter(req, { archivedAt: null, status: { $nin: ['cancelled'] } }, '_id');
  if (req.query.project) filter._id = assertObjectId(req.query.project);
  const projects = await Project.find(filter).select('name code status').sort({ createdAt: -1 }).limit(100).lean();
  const out = [];
  for (const p of projects) {
    const c = await buildComparison(p._id);
    if (c.rows.length) out.push({ project: p, ...c });
  }
  if (req.query.format === 'csv') {
    const rows = out.flatMap((p) => p.rows.map((r) => ({ ...r, projectName: p.project.name })));
    return sendCsv(res, 'acw-planned-vs-supplied.csv', rows, [
      { label: 'Project', value: 'projectName' }, { label: 'Material', value: (r) => r.materialSnapshot?.name }, { label: 'Unit', value: 'unit' },
      { label: 'Planned qty', value: (r) => r.plannedQtyMilli / 1000 }, { label: 'Supplied qty', value: (r) => r.suppliedQtyMilli / 1000 }, { label: 'Remaining qty', value: (r) => r.remainingQtyMilli / 1000 },
      { label: 'Planned value (INR)', value: (r) => (r.plannedValue / 100).toFixed(2) }, { label: 'Supplied value (INR)', value: (r) => (r.suppliedValue / 100).toFixed(2) }, { label: 'Over-supplied', value: (r) => (r.overSupplied ? 'yes' : 'no') },
    ]);
  }
  ok(res, out);
}
