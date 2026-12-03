import {
  AdditionalWorkRequest, AuditLog, Customer, DailyWorkRegister, DelayRecord, Design, Enquiry, Estimate, Expense, FileMetadata, Invoice,
  LabourAttendance, Material, MaterialSupply, Payment, Project, ProjectStage, SiteIssue, SiteVisit, WorkAssignment, CommunicationLog, BackupRecord,
} from '../models/index.js';
import * as Models from '../models/index.js';
import { hasPermission } from '../constants/permissions.js';
import { audit, getProjectScope, getSettings, scopeFilter } from '../services/core.js';
import { projectFinancials } from './project.controller.js';
import { buildLedger } from './payment.controller.js';
import { dprPdf, estimatePdf, invoicePdf, ledgerPdf, receiptPdf, sendPdf, tablePdf } from '../services/pdf.js';
import { assertProjectAccess } from '../services/core.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, escapeRegex, ok, sendCsv, toCsv } from '../utils/http.js';
import { formatINR } from '../utils/money.js';
import { EJSON } from 'bson';

const monthKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
function lastMonths(n) {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) out.push(monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
  return out;
}

// ====================== Dashboard (real data only) ======================
export async function dashboard(req, res) {
  const u = req.user;
  const scope = await getProjectScope(req);
  const pf = scope === null ? {} : { project: { $in: scope } };
  const projectFilter = scope === null ? { archivedAt: null } : { archivedAt: null, _id: { $in: scope } };
  const canFinance = hasPermission(u, 'invoices:view') || hasPermission(u, 'reports:financial');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const in7 = new Date(today.getTime() + 7 * 86400_000);

  const [projectCounts, activeProjects, enquiriesNew, upcomingVisits, pendingDprs, openIssues, openDelays, designsInReview, pendingExpenses, pendingStageApprovals, myTasks, recentActivity] = await Promise.all([
    Project.aggregate([{ $match: projectFilter }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Project.find({ ...projectFilter, status: { $in: ['in_progress', 'approved', 'design', 'planning', 'quotation'] } }).select('name code status expectedCompletionDate customer manager').populate('customer', 'name').sort({ updatedAt: -1 }).limit(8).lean(),
    hasPermission(u, 'enquiries:view') ? Enquiry.find({ status: 'new' }).select('reference name service submittedAt').sort({ submittedAt: -1 }).limit(5).lean() : [],
    SiteVisit.find({ ...pf, status: 'scheduled', scheduledAt: { $gte: today, $lte: in7 } }).populate('project', 'name').populate('visitor', 'name').sort({ scheduledAt: 1 }).limit(6).lean(),
    hasPermission(u, 'siteOps:approve') ? DailyWorkRegister.countDocuments({ ...pf, status: 'submitted' }) : 0,
    SiteIssue.countDocuments({ ...pf, status: { $in: ['open', 'in_progress'] } }),
    DelayRecord.countDocuments({ ...pf, status: 'open' }),
    hasPermission(u, 'designs:approve') ? Design.countDocuments({ ...pf, status: 'under_review' }) : 0,
    hasPermission(u, 'expenses:approve') ? Expense.countDocuments({ status: 'pending' }) : 0,
    hasPermission(u, 'projects:approve') || hasPermission(u, 'siteOps:approve') ? Promise.all([ProjectStage.countDocuments({ ...pf, status: 'completion_requested' }), WorkAssignment.countDocuments({ ...pf, status: 'completion_requested' })]).then(([a, b]) => a + b) : 0,
    WorkAssignment.find({ assignedUsers: u._id, status: { $in: ['todo', 'in_progress'] } }).populate('project', 'name').sort({ dueDate: 1 }).limit(6).lean(),
    AuditLog.find(hasPermission(u, 'auditLogs:view') ? {} : { actor: u._id }).sort({ createdAt: -1 }).limit(8).select('actorName action summary createdAt module').lean(),
  ]);
  const ids = activeProjects.map((p) => p._id);
  const progress = await ProjectStage.aggregate([{ $match: { project: { $in: ids } } }, { $group: { _id: '$project', avg: { $avg: '$progress' } } }]);

  let finance = null;
  if (canFinance) {
    const invMatch = { status: { $in: ['issued', 'partially_paid', 'overdue'] }, ...pf };
    const months = lastMonths(6);
    const since = new Date(`${months[0]}-01T00:00:00Z`);
    const [outstanding, overdueList, collected, billed, expenses, monthly, monthlyExp, dueSoon] = await Promise.all([
      Invoice.aggregate([{ $match: invMatch }, { $group: { _id: null, total: { $sum: '$outstanding' }, overdue: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, '$outstanding', 0] } }, n: { $sum: 1 } } }]),
      Invoice.find({ ...pf, status: 'overdue' }).select('number customerSnapshot outstanding dueDate').sort({ dueDate: 1 }).limit(5).lean(),
      Payment.aggregate([{ $match: { ...pf, status: 'recorded', date: { $gte: new Date(today.getFullYear(), today.getMonth(), 1) } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Invoice.aggregate([{ $match: { ...pf, status: { $nin: ['draft', 'cancelled'] }, invoiceDate: { $gte: new Date(today.getFullYear(), today.getMonth(), 1) } } }, { $group: { _id: null, total: { $sum: '$totals.grandTotal' } } }]),
      Expense.aggregate([{ $match: { ...pf, status: 'approved', date: { $gte: new Date(today.getFullYear(), today.getMonth(), 1) } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Payment.aggregate([{ $match: { ...pf, status: 'recorded', date: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amount' } } }]),
      Expense.aggregate([{ $match: { ...pf, status: 'approved', date: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amount' } } }]),
      Invoice.find({ ...pf, status: { $in: ['issued', 'partially_paid'] }, dueDate: { $gte: today, $lte: in7 } }).select('number customerSnapshot outstanding dueDate').sort({ dueDate: 1 }).limit(5).lean(),
    ]);
    finance = {
      outstanding: outstanding[0]?.total || 0, overdue: outstanding[0]?.overdue || 0, openInvoices: outstanding[0]?.n || 0,
      collectedThisMonth: collected[0]?.total || 0, billedThisMonth: billed[0]?.total || 0, expensesThisMonth: expenses[0]?.total || 0,
      overdueInvoices: overdueList, dueSoon,
      cashflow: months.map((m) => ({ month: m, collected: monthly.find((x) => x._id === m)?.total || 0, expenses: monthlyExp.find((x) => x._id === m)?.total || 0 })),
    };
  }

  const counts = Object.fromEntries(projectCounts.map((c) => [c._id, c.n]));
  ok(res, {
    projects: {
      counts, total: projectCounts.reduce((s, c) => s + c.n, 0), active: (counts.in_progress || 0),
      list: activeProjects.map((p) => ({ ...p, progress: Math.round(progress.find((x) => String(x._id) === String(p._id))?.avg || 0) })),
    },
    enquiries: enquiriesNew,
    newEnquiryCount: hasPermission(u, 'enquiries:view') ? await Enquiry.countDocuments({ status: 'new' }) : null,
    upcomingVisits,
    approvals: { dprs: pendingDprs, designs: designsInReview, expenses: pendingExpenses, completions: pendingStageApprovals },
    site: { openIssues, openDelays },
    myTasks,
    recentActivity,
    finance,
  });
}

// ====================== Global search ======================
export async function globalSearch(req, res) {
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q.length < 2) return ok(res, []);
  const rx = new RegExp(escapeRegex(q), 'i');
  const u = req.user;
  const scope = await getProjectScope(req);
  const pScope = scope === null ? {} : { _id: { $in: scope } };
  const tasks = [];
  if (hasPermission(u, 'projects:view')) tasks.push(Project.find({ ...pScope, $or: [{ name: rx }, { code: rx }, { city: rx }] }).select('name code status').limit(5).lean().then((r) => r.map((x) => ({ type: 'project', id: x._id, title: x.name, subtitle: `${x.code} · ${x.status.replace('_', ' ')}`, href: `/projects/${x._id}` }))));
  if (hasPermission(u, 'customers:view') && scope === null) tasks.push(Customer.find({ $or: [{ name: rx }, { code: rx }, { phone: rx }, { email: rx }] }).select('name code phone').limit(5).lean().then((r) => r.map((x) => ({ type: 'customer', id: x._id, title: x.name, subtitle: `${x.code} · ${x.phone}`, href: `/customers/${x._id}` }))));
  if (hasPermission(u, 'invoices:view')) tasks.push(Invoice.find({ $or: [{ number: rx }, { 'customerSnapshot.name': rx }], ...(scope === null ? {} : { project: { $in: scope } }) }).select('number draftRef status customerSnapshot totals').limit(5).lean().then((r) => r.map((x) => ({ type: 'invoice', id: x._id, title: x.number || x.draftRef, subtitle: `${x.customerSnapshot?.name} · ${formatINR(x.totals.grandTotal)} · ${x.status}`, href: `/invoices/${x._id}` }))));
  if (hasPermission(u, 'enquiries:view')) tasks.push(Enquiry.find({ $or: [{ reference: rx }, { name: rx }, { phone: rx }] }).select('reference name status').limit(5).lean().then((r) => r.map((x) => ({ type: 'enquiry', id: x._id, title: `${x.reference} · ${x.name}`, subtitle: x.status, href: `/enquiries/${x._id}` }))));
  if (hasPermission(u, 'materials:view')) tasks.push(Material.find({ $or: [{ name: rx }, { code: rx }, { brand: rx }] }).select('name code unit').limit(5).lean().then((r) => r.map((x) => ({ type: 'material', id: x._id, title: x.name, subtitle: `${x.code} · per ${x.unit}`, href: `/materials/${x._id}` }))));
  if (hasPermission(u, 'designs:view')) tasks.push(Design.find({ ...(scope === null ? {} : { project: { $in: scope } }), $or: [{ title: rx }, { code: rx }] }).select('title code status').limit(5).lean().then((r) => r.map((x) => ({ type: 'design', id: x._id, title: x.title, subtitle: `${x.code} · ${x.status.replace('_', ' ')}`, href: `/designs/${x._id}` }))));
  if (hasPermission(u, 'estimates:view')) tasks.push(Estimate.find({ $or: [{ number: rx }, { title: rx }] }).select('number title status').limit(5).lean().then((r) => r.map((x) => ({ type: 'estimate', id: x._id, title: `${x.number} · ${x.title}`, subtitle: x.status, href: `/estimates/${x._id}` }))));
  if (hasPermission(u, 'payments:view')) tasks.push(Payment.find({ $or: [{ receiptNumber: rx }, { reference: rx }] }).select('receiptNumber amount customerSnapshot').limit(5).lean().then((r) => r.map((x) => ({ type: 'payment', id: x._id, title: x.receiptNumber, subtitle: `${x.customerSnapshot?.name} · ${formatINR(x.amount)}`, href: `/payments/${x._id}` }))));
  const results = (await Promise.all(tasks)).flat();
  ok(res, results);
}

// ====================== Reports ======================
export async function reportProjectFinancial(req, res) {
  const filter = await scopeFilter(req, { archivedAt: null }, '_id');
  if (req.query.project) filter._id = assertObjectId(req.query.project);
  if (req.query.status) filter.status = String(req.query.status);
  const projects = await Project.find(filter).select('name code status budget customer').populate('customer', 'name').sort({ createdAt: -1 }).limit(200).lean();
  const rows = [];
  for (const p of projects) {
    const f = await projectFinancials(p._id);
    rows.push({ project: { _id: p._id, name: p.name, code: p.code, status: p.status }, customer: p.customer?.name, budget: p.budget, ...f, cost: f.expenses, margin: f.billed - f.expenses });
  }
  if (req.query.format === 'csv') {
    return sendCsv(res, 'acw-project-financials.csv', rows, [
      { label: 'Project', value: (r) => r.project.name }, { label: 'Code', value: (r) => r.project.code }, { label: 'Customer', value: 'customer' }, { label: 'Status', value: (r) => r.project.status },
      { label: 'Budget', value: (r) => (r.budget / 100).toFixed(2) }, { label: 'Planned material', value: (r) => (r.plannedMaterialCost / 100).toFixed(2) }, { label: 'Supplied material', value: (r) => (r.suppliedMaterialValue / 100).toFixed(2) },
      { label: 'Expenses', value: (r) => (r.expenses / 100).toFixed(2) }, { label: 'Billed', value: (r) => (r.billed / 100).toFixed(2) }, { label: 'Received', value: (r) => (r.received / 100).toFixed(2) }, { label: 'Outstanding', value: (r) => (r.outstanding / 100).toFixed(2) },
    ]);
  }
  if (req.query.format === 'pdf') {
    const settings = await getSettings();
    return sendPdf(res, 'acw-project-financials.pdf', await tablePdf('Project Financial Report', new Date().toLocaleDateString('en-IN'), [
      { label: 'Project', width: 120, value: (r) => `${r.project.name}\n${r.project.code}` }, { label: 'Budget', width: 70, align: 'right', value: (r) => formatINR(r.budget, { symbol: false }) },
      { label: 'Expenses', width: 70, align: 'right', value: (r) => formatINR(r.expenses, { symbol: false }) }, { label: 'Billed', width: 85, align: 'right', value: (r) => formatINR(r.billed, { symbol: false }) },
      { label: 'Received', width: 85, align: 'right', value: (r) => formatINR(r.received, { symbol: false }) }, { label: 'Outstanding', width: 85, align: 'right', bold: true, value: (r) => formatINR(r.outstanding, { symbol: false }) },
    ], rows, settings));
  }
  ok(res, rows);
}

export async function reportRevenue(req, res) {
  const months = lastMonths(Math.min(24, Math.max(3, parseInt(req.query.months, 10) || 12)));
  const since = new Date(`${months[0]}-01T00:00:00Z`);
  const [billed, collected, byCategory] = await Promise.all([
    Invoice.aggregate([{ $match: { status: { $nin: ['draft', 'cancelled'] }, invoiceDate: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$invoiceDate' } }, total: { $sum: '$totals.grandTotal' }, tax: { $sum: '$totals.taxTotal' } } }]),
    Payment.aggregate([{ $match: { status: 'recorded', date: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amount' } } }]),
    Invoice.aggregate([{ $match: { status: { $nin: ['draft', 'cancelled'] }, invoiceDate: { $gte: since } } }, { $group: { _id: '$category', total: { $sum: '$totals.grandTotal' } } }]),
  ]);
  const rows = months.map((m) => ({ month: m, billed: billed.find((x) => x._id === m)?.total || 0, tax: billed.find((x) => x._id === m)?.tax || 0, collected: collected.find((x) => x._id === m)?.total || 0 }));
  if (req.query.format === 'csv') return sendCsv(res, 'acw-revenue.csv', rows, [{ label: 'Month', value: 'month' }, { label: 'Billed', value: (r) => (r.billed / 100).toFixed(2) }, { label: 'Tax', value: (r) => (r.tax / 100).toFixed(2) }, { label: 'Collected', value: (r) => (r.collected / 100).toFixed(2) }]);
  ok(res, { rows, byCategory: Object.fromEntries(byCategory.map((c) => [c._id, c.total])) });
}

export async function reportExpenses(req, res) {
  const match = { status: 'approved' };
  if (req.query.from || req.query.to) { match.date = {}; if (req.query.from) match.date.$gte = new Date(req.query.from); if (req.query.to) match.date.$lte = new Date(req.query.to); }
  if (req.query.project) match.project = assertObjectId(req.query.project);
  const [byCategory, byProject, byMonth] = await Promise.all([
    Expense.aggregate([{ $match: match }, { $group: { _id: '$category', total: { $sum: '$amount' }, n: { $sum: 1 } } }, { $sort: { total: -1 } }]),
    Expense.aggregate([{ $match: match }, { $group: { _id: '$project', total: { $sum: '$amount' } } }, { $lookup: { from: 'projects', localField: '_id', foreignField: '_id', as: 'p' } }, { $project: { total: 1, name: { $ifNull: [{ $arrayElemAt: ['$p.name', 0] }, 'General / overhead'] } } }, { $sort: { total: -1 } }]),
    Expense.aggregate([{ $match: match }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amount' } } }, { $sort: { _id: 1 } }]),
  ]);
  if (req.query.format === 'csv') return sendCsv(res, 'acw-expense-report.csv', byCategory, [{ label: 'Category', value: '_id' }, { label: 'Entries', value: 'n' }, { label: 'Total (INR)', value: (r) => (r.total / 100).toFixed(2) }]);
  ok(res, { byCategory, byProject, byMonth });
}

export async function reportCollections(req, res) {
  const match = { status: 'recorded' };
  if (req.query.from || req.query.to) { match.date = {}; if (req.query.from) match.date.$gte = new Date(req.query.from); if (req.query.to) match.date.$lte = new Date(req.query.to); }
  const [byMethod, byCustomer, outstanding] = await Promise.all([
    Payment.aggregate([{ $match: match }, { $group: { _id: '$method', total: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    Payment.aggregate([{ $match: match }, { $group: { _id: '$customer', total: { $sum: '$amount' }, name: { $first: '$customerSnapshot.name' } } }, { $sort: { total: -1 } }, { $limit: 20 }]),
    Invoice.aggregate([{ $match: { status: { $in: ['issued', 'partially_paid', 'overdue'] } } }, { $group: { _id: '$status', total: { $sum: '$outstanding' }, n: { $sum: 1 } } }]),
  ]);
  if (req.query.format === 'csv') return sendCsv(res, 'acw-collections.csv', byCustomer, [{ label: 'Customer', value: 'name' }, { label: 'Collected (INR)', value: (r) => (r.total / 100).toFixed(2) }]);
  ok(res, { byMethod, byCustomer, outstanding });
}

export async function reportCustomers(req, res) {
  const customers = await Customer.find({ status: { $ne: 'archived' } }).select('name code phone createdAt').lean();
  const [billed, paid, projects] = await Promise.all([
    Invoice.aggregate([{ $match: { status: { $nin: ['draft', 'cancelled'] } } }, { $group: { _id: '$customer', billed: { $sum: '$totals.grandTotal' }, outstanding: { $sum: '$outstanding' } } }]),
    Payment.aggregate([{ $match: { status: 'recorded' } }, { $group: { _id: '$customer', paid: { $sum: '$amount' } } }]),
    Project.aggregate([{ $group: { _id: '$customer', n: { $sum: 1 } } }]),
  ]);
  const f = (arr, id, k) => arr.find((x) => String(x._id) === String(id))?.[k] || 0;
  const rows = customers.map((c) => ({ ...c, projects: f(projects, c._id, 'n'), billed: f(billed, c._id, 'billed'), outstanding: f(billed, c._id, 'outstanding'), paid: f(paid, c._id, 'paid') })).sort((a, b) => b.billed - a.billed);
  if (req.query.format === 'csv') return sendCsv(res, 'acw-customer-report.csv', rows, [{ label: 'Code', value: 'code' }, { label: 'Customer', value: 'name' }, { label: 'Projects', value: 'projects' }, { label: 'Billed', value: (r) => (r.billed / 100).toFixed(2) }, { label: 'Paid', value: (r) => (r.paid / 100).toFixed(2) }, { label: 'Outstanding', value: (r) => (r.outstanding / 100).toFixed(2) }]);
  ok(res, rows);
}

/** Owner-level profitability: billed revenue vs recorded costs (approved expenses incl. labour payments). */
export async function reportProfitability(req, res) {
  const projects = await Project.find({ archivedAt: null, status: { $ne: 'cancelled' } }).select('name code status budget').lean();
  const rows = [];
  for (const p of projects) {
    const f = await projectFinancials(p._id);
    if (!f.billed && !f.expenses) continue;
    rows.push({ project: p, revenue: f.billed, expenses: f.expenses, received: f.received, profit: f.billed - f.expenses, marginPercent: f.billed ? Math.round(((f.billed - f.expenses) / f.billed) * 1000) / 10 : null });
  }
  rows.sort((a, b) => b.profit - a.profit);
  if (req.query.format === 'csv') return sendCsv(res, 'acw-profitability.csv', rows, [{ label: 'Project', value: (r) => r.project.name }, { label: 'Revenue billed', value: (r) => (r.revenue / 100).toFixed(2) }, { label: 'Costs', value: (r) => (r.expenses / 100).toFixed(2) }, { label: 'Gross margin', value: (r) => (r.profit / 100).toFixed(2) }, { label: 'Margin %', value: 'marginPercent' }]);
  ok(res, { rows, note: 'Revenue is billed invoice value (incl. tax). Costs are approved expenses including labour payments. Material supplied is billed to customers and therefore appears in revenue; purchase costs must be recorded as expenses to be reflected here.' });
}

export async function reportSiteActivity(req, res) {
  const pf = await scopeFilter(req, {});
  const since = new Date(Date.now() - 30 * 86400_000);
  const [dprs, issues, delays, attendance] = await Promise.all([
    DailyWorkRegister.aggregate([{ $match: { ...pf, date: { $gte: since } } }, { $group: { _id: '$project', n: { $sum: 1 }, labour: { $sum: '$labourCount' } } }, { $lookup: { from: 'projects', localField: '_id', foreignField: '_id', as: 'p' } }, { $project: { n: 1, labour: 1, name: { $arrayElemAt: ['$p.name', 0] } } }]),
    SiteIssue.aggregate([{ $match: pf }, { $group: { _id: { status: '$status', priority: '$priority' }, n: { $sum: 1 } } }]),
    DelayRecord.aggregate([{ $match: pf }, { $group: { _id: '$responsibleParty', days: { $sum: '$delayDays' }, n: { $sum: 1 } } }]),
    LabourAttendance.aggregate([{ $match: { ...pf, date: { $gte: since } } }, { $group: { _id: '$status', n: { $sum: 1 }, wages: { $sum: '$wage' } } }]),
  ]);
  ok(res, { dprs, issues, delays, attendance });
}

// ====================== PDFs ======================
export async function invoicePdfRoute(req, res) {
  const inv = await Invoice.findById(assertObjectId(req.params.id)).lean();
  if (!inv) throw notFound('Invoice');
  if (inv.project) await assertProjectAccess(req, inv.project);
  sendPdf(res, `${inv.number || inv.draftRef}.pdf`, await invoicePdf(inv, await getSettings()), { inline: req.query.download !== '1' });
}
export async function estimatePdfRoute(req, res) {
  const e = await Estimate.findById(assertObjectId(req.params.id)).populate('project', 'name code siteAddress').lean();
  if (!e) throw notFound('Estimate');
  if (e.project) await assertProjectAccess(req, e.project._id);
  const v = e.versions.find((x) => x.version === Number(req.query.version || e.currentVersion));
  if (!v) throw notFound('Estimate version');
  sendPdf(res, `${e.number}-v${v.version}.pdf`, await estimatePdf(e, v, await getSettings()), { inline: req.query.download !== '1' });
}
export async function receiptPdfRoute(req, res) {
  const p = await Payment.findById(assertObjectId(req.params.id)).populate('project', 'name code').lean();
  if (!p) throw notFound('Payment');
  sendPdf(res, `${p.receiptNumber}.pdf`, await receiptPdf(p, await getSettings()), { inline: req.query.download !== '1' });
}
export async function ledgerPdfRoute(req, res) {
  const ledger = await buildLedger(assertObjectId(req.params.customerId), { projectId: req.query.project ? assertObjectId(req.query.project) : undefined, from: req.query.from, to: req.query.to });
  sendPdf(res, `statement-${ledger.customer.code}.pdf`, await ledgerPdf(ledger, await getSettings(), { from: req.query.from, to: req.query.to }), { inline: req.query.download !== '1' });
}
export async function dprPdfRoute(req, res) {
  const d = await DailyWorkRegister.findById(assertObjectId(req.params.id)).populate('project', 'name code siteAddress').populate('createdBy', 'name').populate('stage', 'name').lean();
  if (!d) throw notFound('Daily report');
  await assertProjectAccess(req, d.project._id);
  const internal = req.query.internal === '1' && (hasPermission(req.user, 'expenses:view'));
  sendPdf(res, `${d.code}.pdf`, await dprPdf(d, await getSettings(), { includeInternal: internal }), { inline: req.query.download !== '1' });
}

// ====================== Backup & export centre ======================
const EXPORTABLE = {
  customers: { model: Customer, label: 'Customers' }, projects: { model: Project, label: 'Projects' }, enquiries: { model: Enquiry, label: 'Enquiries' },
  invoices: { model: Invoice, label: 'Invoices' }, payments: { model: Payment, label: 'Payments' }, expenses: { model: Expense, label: 'Expenses' },
  materials: { model: Material, label: 'Material catalogue' }, supplies: { model: MaterialSupply, label: 'Material supply' }, estimates: { model: Estimate, label: 'Estimates' },
  dprs: { model: DailyWorkRegister, label: 'Daily work register' }, attendance: { model: LabourAttendance, label: 'Labour attendance' }, designs: { model: Design, label: 'Designs (metadata)' },
  changeRequests: { model: AdditionalWorkRequest, label: 'Change requests' }, communications: { model: CommunicationLog, label: 'Communication log' },
};

export async function exportCentre(_req, res) {
  const counts = {};
  for (const [k, v] of Object.entries(EXPORTABLE)) counts[k] = await v.model.estimatedDocumentCount();
  const history = await BackupRecord.find().sort({ createdAt: -1 }).limit(30).populate('createdBy', 'name').lean();
  ok(res, { datasets: Object.entries(EXPORTABLE).map(([key, v]) => ({ key, label: v.label, count: counts[key] })), history });
}

export async function exportDataset(req, res) {
  const ds = EXPORTABLE[req.params.dataset];
  if (!ds) throw notFound('Dataset');
  const rows = await ds.model.find().sort({ createdAt: -1 }).limit(50000).lean();
  await BackupRecord.create({ type: 'export', scope: [req.params.dataset], documentCounts: { [req.params.dataset]: rows.length }, createdBy: req.user._id });
  await audit(req, { action: 'backups.export', module: 'backups', summary: `Exported ${ds.label} (${rows.length} records)` });
  if (req.query.format === 'json') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="acw-${req.params.dataset}-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.send(EJSON.stringify(rows, { relaxed: true }));
  }
  const flat = rows.map((r) => flatten(r));
  const keys = [...new Set(flat.flatMap((r) => Object.keys(r)))].filter((k) => !/passwordHash|tokenHash|storageKey|ipHash/.test(k)).slice(0, 80);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="acw-${req.params.dataset}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(toCsv(flat, keys.map((k) => ({ label: k, value: k }))));
}

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) && !v._bsontype) flatten(v, key, out);
    else if (Array.isArray(v)) out[key] = v.length && typeof v[0] === 'object' && !v[0]?._bsontype ? `${v.length} item(s)` : v.map(String).join(' | ');
    else out[key] = v?._bsontype ? String(v) : v;
  }
  return out;
}

export const BACKUP_COLLECTIONS = ['Role', 'User', 'Customer', 'Enquiry', 'Project', 'ProjectStage', 'ProjectActivity', 'WorkAssignment', 'Design', 'FileMetadata', 'Material', 'Supplier', 'ProjectMaterialPlan', 'MaterialSupply', 'Estimate', 'Invoice', 'Payment', 'CreditNote', 'LedgerAdjustment', 'Expense', 'Labour', 'LabourAttendance', 'LabourPayment', 'DailyWorkRegister', 'SiteVisit', 'SiteIssue', 'DelayRecord', 'AdditionalWorkRequest', 'Notification', 'CommunicationLog', 'MessageTemplate', 'WhatsAppMessage', 'AuditLog', 'Counter', 'CompanySetting', 'PublicService', 'PublicDesign', 'Testimonial'];

/**
 * Full logical backup (EJSON) of all business collections, stored privately.
 * Secrets (password hashes, session/reset tokens) are excluded. Uploaded file
 * binaries live in object storage and must be backed up with the bucket's own
 * versioning/replication (documented in DEPLOYMENT.md).
 */
export async function createBackup(req, res) {
  const data = {};
  const counts = {};
  for (const name of BACKUP_COLLECTIONS) {
    let q = Models[name].find();
    if (name === 'User') q = q.select('-passwordHash -failedLoginAttempts -lockUntil');
    const docs = await q.lean();
    data[name] = docs;
    counts[name] = docs.length;
  }
  const payload = Buffer.from(EJSON.stringify({ app: 'acw-erp', version: 1, createdAt: new Date(), counts, data }, { relaxed: false }));
  const { makeStorageKey, putObject } = await import('../integrations/storage.js');
  const key = makeStorageKey('json');
  const driver = await putObject(key, payload, 'application/json');
  const file = await Models.FileMetadata.create({
    originalName: `acw-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`, storageKey: key, driver, mimeType: 'application/json',
    size: payload.length, module: 'backups', category: 'other', title: 'ERP backup', uploadedBy: req.user._id, uploadedVia: 'system',
  });
  const rec = await BackupRecord.create({ type: 'backup', scope: BACKUP_COLLECTIONS, file: file._id, documentCounts: counts, size: payload.length, createdBy: req.user._id });
  await audit(req, { action: 'backups.created', module: 'backups', entityType: 'BackupRecord', entityId: rec._id, summary: `Created full backup (${(payload.length / 1024).toFixed(1)} KB)` });
  ok(res, { _id: rec._id, file: file._id, size: payload.length, counts });
}

/** Restore validates the backup and reports what would change. Destructive restore is CLI-only (scripts/restore.js) by design. */
export async function validateBackup(req, res) {
  if (!req.file) throw new AppError(422, 'Choose a backup file');
  let parsed;
  try { parsed = EJSON.parse(req.file.buffer.toString('utf8')); } catch { throw new AppError(422, 'This is not a valid ACW backup file'); }
  if (parsed?.app !== 'acw-erp' || !parsed.data) throw new AppError(422, 'This is not a valid ACW backup file');
  const current = {};
  for (const name of Object.keys(parsed.counts || {})) if (Models[name]) current[name] = await Models[name].estimatedDocumentCount();
  await audit(req, { action: 'backups.validated', module: 'backups', summary: `Validated backup from ${new Date(parsed.createdAt).toISOString()}` });
  ok(res, { valid: true, createdAt: parsed.createdAt, counts: parsed.counts, current, instructions: 'To restore, stop the API and run: npm run restore -- <backup-file.json> --confirm (see docs/DEPLOYMENT.md).' });
}
