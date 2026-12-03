import { z } from 'zod';
import { env } from '../config/env.js';
import { COMM_CHANNELS } from '../constants/enums.js';
import { CommunicationLog, Customer, DailyWorkRegister, Estimate, Invoice, MessageTemplate, Payment, Project, WhatsAppMessage } from '../models/index.js';
import { assertProjectAccess, audit, generateNumber, getSettings, notifyPermission, scopeFilter } from '../services/core.js';
import { dprPdf, estimatePdf, invoicePdf, receiptPdf } from '../services/pdf.js';
import { sendTemplate, verifyWebhookSignature, whatsappConfigured } from '../integrations/whatsapp.js';
import { emailConfigured, sendEmail } from '../integrations/email.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, created, dateRangeFilter, ok, paginate, parsePagination, searchFilter } from '../utils/http.js';
import { formatINR } from '../utils/money.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const opt = (max) => z.string().trim().max(max).optional().or(z.literal(''));

export const schemas = {
  log: z.object({
    customer: objectId.optional().or(z.literal('')), project: objectId.optional().or(z.literal('')), channel: z.enum(COMM_CHANNELS),
    direction: z.enum(['outbound', 'inbound', 'internal']).optional(), purpose: z.enum(['quotation', 'invoice', 'receipt', 'site_report', 'project_update', 'reminder', 'general', 'design']).optional(),
    subject: opt(300), body: z.string().trim().min(1, 'Add a summary').max(5000), recipient: opt(200), callDurationMinutes: z.coerce.number().min(0).max(600).optional(), followUpDate: z.coerce.date().optional(),
  }),
  send: z.object({
    channel: z.enum(['whatsapp', 'email']),
    documentType: z.enum(['invoice', 'estimate', 'receipt', 'dpr', 'reminder']),
    documentId: objectId,
    recipient: opt(200),
    message: opt(2000),
  }),
  template: z.object({
    name: z.string().trim().min(2).max(160), key: z.string().trim().regex(/^[a-z0-9_]+$/).max(60), category: z.enum(['billing', 'collections', 'site_ops', 'design', 'quotation', 'general']).optional(),
    channels: z.array(z.enum(['whatsapp', 'email'])).min(1), whatsappTemplateName: opt(120), language: opt(10), subject: opt(300), body: z.string().trim().min(5).max(4000), active: z.boolean().optional(),
  }),
};

const render = (tpl, vars) => String(tpl || '').replace(/{{\s*(\w+)\s*}}/g, (_, k) => (vars[k] ?? ''));
const dateIN = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

export async function integrationState(_req, res) {
  ok(res, {
    whatsapp: { configured: whatsappConfigured(), webhookConfigured: Boolean(env.whatsapp.verifyToken && env.whatsapp.appSecret), apiVersion: env.whatsapp.apiVersion },
    email: { configured: emailConfigured() },
  });
}

export async function listLogs(req, res) {
  let filter = { ...searchFilter(req.query.q, ['code', 'subject', 'body', 'recipient', 'document.number']), ...dateRangeFilter('createdAt', req.query.from, req.query.to) };
  if (req.query.channel) filter.channel = String(req.query.channel);
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.customer) filter.customer = assertObjectId(req.query.customer);
  if (req.query.project) filter.project = assertObjectId(req.query.project);
  if (req.query.purpose) filter.purpose = String(req.query.purpose);
  const scope = await scopeFilter(req, {});
  if (scope.project) filter.$or = [{ project: scope.project }, { sentBy: req.user._id }];
  const pg = parsePagination(req.query, { defaultLimit: 30 });
  const { items, meta } = await paginate(CommunicationLog, filter, pg, { sort: { createdAt: -1 }, populate: [{ path: 'customer', select: 'name code phone' }, { path: 'project', select: 'name code' }, { path: 'sentBy', select: 'name' }] });
  const counts = await CommunicationLog.aggregate([{ $group: { _id: { channel: '$channel', status: '$status' }, n: { $sum: 1 } } }]);
  ok(res, items, { ...meta, counts });
}

export async function createLog(req, res) {
  const b = req.body;
  if (b.project) await assertProjectAccess(req, b.project);
  const code = await generateNumber('COM-', { padding: 5 });
  const l = await CommunicationLog.create({ ...b, customer: b.customer || undefined, project: b.project || undefined, code, status: 'logged', sentBy: req.user._id });
  await audit(req, { action: 'communications.logged', module: 'communications', entityType: 'CommunicationLog', entityId: l._id, summary: `Logged ${b.channel} communication ${code}` });
  created(res, l);
}

/** Resolves a shareable document, its PDF and template variables. Internal costs are never shared. */
async function resolveDocument(type, id, req) {
  const settings = await getSettings();
  if (type === 'invoice' || type === 'reminder') {
    const inv = await Invoice.findById(id).lean();
    if (!inv) throw notFound('Invoice');
    if (inv.status === 'draft') throw new AppError(400, 'Draft invoices cannot be shared. Issue the invoice first.');
    if (inv.project) await assertProjectAccess(req, inv.project);
    const customer = await Customer.findById(inv.customer).lean();
    return {
      customer, project: inv.project, number: inv.number, purpose: type === 'reminder' ? 'reminder' : 'invoice', templateKey: type === 'reminder' ? 'payment_reminder' : 'invoice_issued',
      vars: { customer_name: customer.name, invoice_number: inv.number, amount: formatINR(inv.totals.grandTotal), outstanding: formatINR(inv.outstanding), due_date: dateIN(inv.dueDate) },
      pdf: async () => ({ buffer: await invoicePdf(inv, settings), filename: `${inv.number}.pdf` }),
      onSent: async (channel) => Invoice.updateOne({ _id: inv._id }, { $push: { remindersSent: { at: new Date(), channel, by: req.user._id, status: 'sent' } } }),
    };
  }
  if (type === 'estimate') {
    const e = await Estimate.findById(id).populate('project', 'name code siteAddress').lean();
    if (!e) throw notFound('Estimate');
    if (e.project) await assertProjectAccess(req, e.project._id);
    const v = e.versions.find((x) => x.version === e.currentVersion);
    const customer = await Customer.findById(e.customer).lean();
    return {
      customer, project: e.project?._id, number: `${e.number} v${v.version}`, purpose: 'quotation', templateKey: 'quotation_shared',
      vars: { customer_name: customer.name, estimate_number: e.number, amount: formatINR(v.totals.grandTotal), valid_until: dateIN(v.validUntil) },
      pdf: async () => ({ buffer: await estimatePdf(e, v, settings), filename: `${e.number}-v${v.version}.pdf` }),
      onSent: async (channel) => {
        if (e.status === 'draft') await Estimate.updateOne({ _id: e._id, 'versions.version': v.version }, { $set: { status: 'sent', 'versions.$.status': 'sent', 'versions.$.sentAt': new Date() }, $push: { 'versions.$.sentVia': channel } });
      },
    };
  }
  if (type === 'receipt') {
    const p = await Payment.findById(id).populate('project', 'name code').lean();
    if (!p) throw notFound('Payment');
    const customer = await Customer.findById(p.customer).lean();
    return {
      customer, project: p.project?._id, number: p.receiptNumber, purpose: 'receipt', templateKey: 'payment_receipt',
      vars: { customer_name: customer.name, receipt_number: p.receiptNumber, amount: formatINR(p.amount), date: dateIN(p.date) },
      pdf: async () => ({ buffer: await receiptPdf(p, settings), filename: `${p.receiptNumber}.pdf` }),
    };
  }
  if (type === 'dpr') {
    const d = await DailyWorkRegister.findById(id).populate('project', 'name code siteAddress customer').populate('createdBy', 'name').populate('stage', 'name').lean();
    if (!d) throw notFound('Daily report');
    await assertProjectAccess(req, d.project._id);
    if (!['reviewed', 'approved'].includes(d.status)) throw new AppError(400, 'Only reviewed or approved daily reports can be shared with the customer');
    const customer = await Customer.findById(d.project.customer).lean();
    return {
      customer, project: d.project._id, number: d.code, purpose: 'site_report', templateKey: 'site_report',
      vars: { customer_name: customer.name, project_name: d.project.name, date: dateIN(d.date), summary: d.workCompleted.slice(0, 500) },
      pdf: async () => ({ buffer: await dprPdf(d, settings, { includeInternal: false }), filename: `${d.code}.pdf` }),
    };
  }
  throw new AppError(400, 'Unsupported document type');
}

/** Preview of what will be sent (used by the share dialogs before confirming). */
export async function previewShare(req, res) {
  const type = String(req.query.documentType);
  const id = assertObjectId(req.query.documentId);
  const doc = await resolveDocument(type, id, req);
  const tpl = await MessageTemplate.findOne({ key: doc.templateKey, active: true }).lean();
  ok(res, {
    recipient: { name: doc.customer.name, phone: doc.customer.phone, email: doc.customer.email },
    number: doc.number, templateName: tpl?.whatsappTemplateName || doc.templateKey, subject: render(tpl?.subject, doc.vars), body: render(tpl?.body, doc.vars),
    whatsappConfigured: whatsappConfigured(), emailConfigured: emailConfigured(),
  });
}

export async function sendDocument(req, res) {
  const { channel, documentType, documentId, recipient, message } = req.body;
  const doc = await resolveDocument(documentType, assertObjectId(documentId), req);
  const tpl = await MessageTemplate.findOne({ key: doc.templateKey, active: true }).lean();
  const body = message || render(tpl?.body, doc.vars);
  const to = recipient || (channel === 'whatsapp' ? doc.customer.phone : doc.customer.email);
  if (!to) throw new AppError(422, `Customer has no ${channel === 'whatsapp' ? 'phone number' : 'email address'} on file`);
  const code = await generateNumber('COM-', { padding: 5 });
  const log = await CommunicationLog.create({
    code, customer: doc.customer._id, project: doc.project, channel, direction: 'outbound', purpose: doc.purpose,
    subject: render(tpl?.subject, doc.vars) || `${doc.number}`, body, recipient: to, document: { type: documentType, id: documentId, number: doc.number },
    template: tpl?._id, status: 'queued', sentBy: req.user._id,
  });
  let result;
  if (channel === 'whatsapp') {
    const wa = await WhatsAppMessage.create({ communicationLog: log._id, to, templateName: tpl?.whatsappTemplateName || doc.templateKey, language: tpl?.language || 'en', parameters: (tpl?.variables || []).map((v) => doc.vars[v] ?? ''), bodyPreview: body, status: 'queued', sentBy: req.user._id });
    if (!whatsappConfigured()) {
      result = { status: 'not_configured' };
    } else {
      const pdf = await doc.pdf();
      result = await sendTemplate({ to, templateName: wa.templateName, language: wa.language, bodyParams: wa.parameters, document: pdf });
    }
    wa.status = result.status;
    wa.providerMessageId = result.providerMessageId;
    wa.error = result.error;
    wa.attempts = result.attempts || 0;
    wa.lastAttemptAt = new Date();
    wa.statusHistory.push({ status: result.status });
    await wa.save();
  } else {
    const pdf = emailConfigured() ? await doc.pdf() : null;
    result = await sendEmail({ to, subject: log.subject, text: body, attachments: pdf ? [{ filename: pdf.filename, content: pdf.buffer }] : undefined });
  }
  log.status = result.status;
  log.error = result.error;
  await log.save();
  if (result.status === 'sent' && doc.onSent) await doc.onSent(channel);
  if (result.status === 'failed') await notifyPermission('communications:manage', { type: 'integration_failure', title: `${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} delivery failed`, message: `${doc.number}: ${result.error}`, link: '/communication/history', priority: 'high' });
  await audit(req, { action: `communications.${channel}_${result.status}`, module: 'communications', entityType: 'CommunicationLog', entityId: log._id, summary: `${channel} ${documentType} ${doc.number} to ${doc.customer.name}: ${result.status}`, success: result.status === 'sent' });
  const statusMessage = {
    sent: `${channel === 'whatsapp' ? 'WhatsApp message' : 'Email'} sent to ${doc.customer.name}`,
    not_configured: `${channel === 'whatsapp' ? 'WhatsApp Cloud API' : 'Email (SMTP)'} is not configured. The message was logged but not sent.`,
    failed: `Sending failed: ${result.error}`,
  }[result.status];
  ok(res, { log, status: result.status, message: statusMessage });
}

export async function retryMessage(req, res) {
  const wa = await WhatsAppMessage.findOne({ communicationLog: assertObjectId(req.params.id) });
  if (!wa) throw notFound('WhatsApp message');
  if (!['failed', 'not_configured'].includes(wa.status)) throw new AppError(400, 'Only failed messages can be retried');
  if (!whatsappConfigured()) throw new AppError(503, 'WhatsApp Cloud API is not configured', undefined, 'NOT_CONFIGURED');
  const log = await CommunicationLog.findById(wa.communicationLog);
  const doc = log.document?.type ? await resolveDocument(log.document.type, log.document.id, req) : null;
  const result = await sendTemplate({ to: wa.to, templateName: wa.templateName, language: wa.language, bodyParams: wa.parameters, document: doc ? await doc.pdf() : undefined });
  wa.status = result.status; wa.error = result.error; wa.providerMessageId = result.providerMessageId; wa.attempts += result.attempts || 1; wa.lastAttemptAt = new Date();
  wa.statusHistory.push({ status: result.status });
  await wa.save();
  log.status = result.status; log.error = result.error;
  await log.save();
  await audit(req, { action: 'communications.whatsapp_retry', module: 'communications', entityType: 'CommunicationLog', entityId: log._id, summary: `Retried WhatsApp ${log.code}: ${result.status}`, success: result.status === 'sent' });
  ok(res, { status: result.status, error: result.error });
}

export async function whatsappLogs(req, res) {
  const filter = {};
  if (req.query.status) filter.status = String(req.query.status);
  const pg = parsePagination(req.query, { defaultLimit: 30 });
  const { items, meta } = await paginate(WhatsAppMessage, filter, pg, { sort: { createdAt: -1 }, populate: [{ path: 'communicationLog', select: 'code customer project document purpose', populate: [{ path: 'customer', select: 'name' }] }, { path: 'sentBy', select: 'name' }] });
  const counts = await WhatsAppMessage.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  ok(res, items, { ...meta, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])), configured: whatsappConfigured() });
}

// ---------------- Templates ----------------
export async function listTemplates(_req, res) { ok(res, await MessageTemplate.find().sort({ category: 1, name: 1 }).lean()); }
export async function createTemplate(req, res) {
  const t = await MessageTemplate.create({ ...req.body, variables: [...new Set([...(req.body.body.matchAll(/{{\s*(\w+)\s*}}/g))].map((m) => m[1]))], createdBy: req.user._id });
  await audit(req, { action: 'communications.template_created', module: 'communications', entityType: 'MessageTemplate', entityId: t._id, summary: `Created template ${t.name}` });
  created(res, t);
}
export async function updateTemplate(req, res) {
  const t = await MessageTemplate.findById(assertObjectId(req.params.id));
  if (!t) throw notFound('Template');
  Object.assign(t, req.body, { variables: [...new Set([...(req.body.body.matchAll(/{{\s*(\w+)\s*}}/g))].map((m) => m[1]))] });
  await t.save();
  await audit(req, { action: 'communications.template_updated', module: 'communications', entityType: 'MessageTemplate', entityId: t._id, summary: `Updated template ${t.name}` });
  ok(res, t);
}

// ---------------- WhatsApp webhook (delivery status) ----------------
export function webhookVerify(req, res) {
  if (req.query['hub.mode'] === 'subscribe' && env.whatsapp.verifyToken && req.query['hub.verify_token'] === env.whatsapp.verifyToken) {
    return res.status(200).send(String(req.query['hub.challenge'] || ''));
  }
  return res.sendStatus(403);
}

export async function webhookReceive(req, res) {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!verifyWebhookSignature(raw, req.get('x-hub-signature-256'))) return res.sendStatus(401);
  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); } catch { return res.sendStatus(400); }
  const statuses = payload?.entry?.flatMap((e) => e.changes || []).flatMap((c) => c.value?.statuses || []) || [];
  for (const s of statuses) {
    const map = { sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed' };
    const status = map[s.status];
    if (!status || !s.id) continue;
    const wa = await WhatsAppMessage.findOneAndUpdate({ providerMessageId: s.id }, { $set: { status, error: s.errors?.[0]?.title }, $push: { statusHistory: { status, raw: { timestamp: s.timestamp } } } }, { returnDocument: 'after' });
    if (wa?.communicationLog) await CommunicationLog.updateOne({ _id: wa.communicationLog }, { $set: { status, error: s.errors?.[0]?.title } });
  }
  return res.sendStatus(200);
}

export { Project };
