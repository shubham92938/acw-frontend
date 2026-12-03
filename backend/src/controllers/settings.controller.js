import { z } from 'zod';
import { integrationStatus } from '../config/env.js';
import { CompanySetting, FileMetadata, Notification, PublicDesign, PublicService, Testimonial } from '../models/index.js';
import { audit, getSettings, invalidateSettingsCache } from '../services/core.js';
import { storeUpload } from '../services/files.js';
import { getObjectStream } from '../integrations/storage.js';
import { hasPermission } from '../constants/permissions.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, created, ok, paginate, parsePagination } from '../utils/http.js';
import { toBasisPoints } from '../utils/money.js';
import { assertProjectAccess } from '../services/core.js';

const str = (max = 300) => z.string().trim().max(max).optional().or(z.literal(''));
const prefix = z.string().trim().min(1).max(20).regex(/^[A-Z0-9/-]+$/i, 'Prefix may contain letters, digits, / and -');
const percent = z.union([z.string(), z.number()]).optional();

export const schemas = {
  company: z.object({
    displayName: str(160), shortName: str(20), legalName: str(160), tagline: str(160), principal: str(160),
    phone: str(20), alternatePhone: str(20), whatsapp: str(20), email: z.string().trim().email().optional().or(z.literal('')),
    website: str(200), businessHours: str(200), serviceAreas: str(500), mapEmbedUrl: z.string().trim().url().max(1000).refine((u) => u.startsWith('https://www.google.com/maps/embed'), 'Use a Google Maps embed URL').optional().or(z.literal('')),
    gstin: z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, 'GSTIN must be 15 characters').optional().or(z.literal('')),
    pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Invalid PAN').optional().or(z.literal('')),
    registrationNumber: str(80), yearEstablished: z.coerce.number().int().min(1900).max(2100).optional().or(z.literal('')),
    address: z.object({ line1: str(300), city: str(100), state: str(100), pincode: str(10) }).partial().optional(),
  }).partial(),
  publicSite: z.object({
    portfolioMode: z.enum(['approved_only', 'hidden']).optional(),
    showIndicativePrices: z.boolean().optional(),
    aboutIntro: str(4000), philosophy: str(4000),
    socialLinks: z.object({ facebook: str(300), instagram: str(300), youtube: str(300), linkedin: str(300) }).partial().optional(),
  }),
  tax: z.object({
    gstEnabled: z.boolean().optional(), intraState: z.boolean().optional(), placeOfSupply: str(100),
    defaultTax: percent, materialTax: percent, labourTax: percent, designTax: percent, serviceTax: percent,
  }),
  numbering: z.object({
    includeYear: z.boolean().optional(), padding: z.coerce.number().int().min(2).max(6).optional(),
    invoice: z.object({ material: prefix, labour: prefix, design: prefix, service: prefix, additional: prefix }).partial().optional(),
    estimate: prefix.optional(), receipt: prefix.optional(), creditNote: prefix.optional(),
    customer: prefix.optional(), project: prefix.optional(), enquiry: prefix.optional(),
  }),
  invoiceDefaults: z.object({ dueDays: z.coerce.number().int().min(0).max(365).optional(), terms: str(6000), footerNote: str(500) }),
  estimateDefaults: z.object({ validityDays: z.coerce.number().int().min(1).max(365).optional(), terms: str(6000) }),
  bank: z.object({ bankName: str(120), branch: str(120), accountHolder: str(160), accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'Account number must be 6–20 digits').optional().or(z.literal('')), ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC').optional().or(z.literal('')), upiId: z.string().trim().regex(/^[\w.-]+@[\w.-]+$/, 'Invalid UPI ID').optional().or(z.literal('')) }).partial(),
  notifications: z.object({ invoiceDueReminderDays: z.coerce.number().int().min(0).max(60), siteVisitReminderHours: z.coerce.number().int().min(1).max(168), notifyNewEnquiry: z.boolean(), autoWhatsAppReminders: z.boolean() }).partial(),
  documents: z.object({ pdfFooter: str(300), showSignature: z.boolean().optional() }),
  security: z.object({ sessionTimeoutMinutes: z.coerce.number().int().min(15).max(1440).optional(), ownerGoogleEmail: z.string().trim().toLowerCase().email().optional().or(z.literal('')) }),
  units: z.object({ units: z.array(z.string().trim().min(1).max(30)).max(80) }),
  service: z.object({
    title: z.string().trim().min(2).max(160), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).max(80),
    shortDescription: str(400), description: str(5000), included: z.array(z.string().trim().max(300)).max(30).optional(),
    benefits: z.array(z.string().trim().max(300)).max(30).optional(), icon: str(40), ctaLabel: str(60),
    order: z.coerce.number().int().min(0).max(1000).optional(), published: z.boolean().optional(), featured: z.boolean().optional(),
    image: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('')).or(z.null()),
  }),
  publicDesign: z.object({
    title: z.string().trim().min(2).max(160), style: z.enum(['modern', 'traditional', 'contemporary', 'minimal', 'other']).optional(),
    category: z.enum(['elevation', 'floor_plan', 'render_3d', 'interior', 'other']).optional(), floors: str(40), plotSize: str(80),
    description: str(2000), featured: z.boolean().optional(), published: z.boolean().optional(), order: z.coerce.number().int().min(0).max(1000).optional(),
    images: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(12).optional(),
  }),
  testimonial: z.object({
    customerName: z.string().trim().min(2).max(120), location: str(120), projectLabel: str(160), quote: z.string().trim().min(10).max(1500),
    consentConfirmed: z.boolean(), published: z.boolean().optional(),
  }).refine((t) => !t.published || t.consentConfirmed, { message: 'Customer consent must be confirmed before publishing', path: ['published'] }),
};

const SECTION_KEYS = ['company', 'publicSite', 'tax', 'numbering', 'invoiceDefaults', 'estimateDefaults', 'bank', 'notifications', 'documents', 'security', 'units'];

function mask(settings, user) {
  const s = { ...settings };
  if (!hasPermission(user, 'settings:manage') && !hasPermission(user, 'invoices:view')) {
    delete s.bank;
  }
  return s;
}

export async function getAllSettings(req, res) {
  const s = await getSettings({ fresh: true });
  const files = await FileMetadata.find({ _id: { $in: [s.company?.logoFile, s.company?.signatureFile].filter(Boolean) } }).select('originalName mimeType').lean();
  ok(res, { ...mask(s, req.user), integrations: integrationStatus(), files });
}

export async function updateSection(req, res) {
  const section = req.params.section;
  if (!SECTION_KEYS.includes(section)) throw notFound('Settings section');
  if (section === 'security' && !req.user.isOwner) throw new AppError(403, 'Only the owner can change security settings');
  const parsed = schemas[section].parse(req.body);
  const current = await getSettings({ fresh: true });
  let update;
  if (section === 'tax') {
    const t = { ...current.tax };
    if (parsed.gstEnabled !== undefined) t.gstEnabled = parsed.gstEnabled;
    if (parsed.intraState !== undefined) t.intraState = parsed.intraState;
    if (parsed.placeOfSupply !== undefined) t.placeOfSupply = parsed.placeOfSupply;
    for (const k of ['default', 'material', 'labour', 'design', 'service']) {
      if (parsed[`${k}Tax`] !== undefined) t[`${k}TaxBp`] = toBasisPoints(parsed[`${k}Tax`], { field: `${k} tax`, max: 5000 });
    }
    update = { tax: t };
  } else if (section === 'units') {
    update = { units: [...new Set(parsed.units)] };
  } else if (section === 'numbering') {
    update = { numbering: { ...current.numbering, ...parsed, invoice: { ...current.numbering?.invoice, ...(parsed.invoice || {}) } } };
  } else {
    const merged = { ...(current[section] || {}), ...parsed };
    if (section === 'company' && parsed.address) merged.address = { ...(current.company?.address || {}), ...parsed.address };
    if (section === 'publicSite' && parsed.socialLinks) merged.socialLinks = { ...(current.publicSite?.socialLinks || {}), ...parsed.socialLinks };
    update = { [section]: merged };
  }
  await CompanySetting.updateOne({ key: 'default' }, { $set: { ...update, updatedBy: req.user._id } });
  invalidateSettingsCache();
  await audit(req, { action: 'settings.updated', module: 'settings', summary: `Updated ${section} settings`, changes: { section, fields: Object.keys(parsed) } });
  ok(res, await getSettings({ fresh: true }));
}

export async function uploadBrandFile(req, res) {
  const which = req.params.which;
  if (!['logo', 'signature'].includes(which)) throw notFound('Upload target');
  if (!req.file) throw new AppError(400, 'Choose an image to upload');
  const file = await storeUpload(req.file, { category: 'other', module: 'settings', title: which, visibility: which === 'logo' ? 'public' : 'private', uploadedBy: req.user._id }, { kind: 'image' });
  await CompanySetting.updateOne({ key: 'default' }, { $set: { [`company.${which}File`]: file._id } });
  invalidateSettingsCache();
  await audit(req, { action: 'settings.brand_file', module: 'settings', summary: `Uploaded company ${which}`, entityType: 'FileMetadata', entityId: file._id });
  created(res, { _id: file._id, originalName: file.originalName });
}

// ---------------- Public website content management ----------------
export async function listServicesAdmin(_req, res) { ok(res, await PublicService.find().sort({ order: 1 }).lean()); }
export async function createService(req, res) {
  const s = await PublicService.create({ ...req.body, image: req.body.image || undefined });
  await audit(req, { action: 'public.service_created', module: 'publicContent', entityType: 'PublicService', entityId: s._id, summary: `Created public service ${s.title}` });
  created(res, s);
}
export async function updateService(req, res) {
  const s = await PublicService.findByIdAndUpdate(assertObjectId(req.params.id), { ...req.body, image: req.body.image || undefined }, { returnDocument: 'after', runValidators: true });
  if (!s) throw notFound('Service');
  await audit(req, { action: 'public.service_updated', module: 'publicContent', entityType: 'PublicService', entityId: s._id, summary: `Updated public service ${s.title}` });
  ok(res, s);
}
export async function deleteService(req, res) {
  const s = await PublicService.findByIdAndDelete(assertObjectId(req.params.id));
  if (!s) throw notFound('Service');
  await audit(req, { action: 'public.service_deleted', module: 'publicContent', entityType: 'PublicService', entityId: s._id, summary: `Deleted public service ${s.title}` });
  ok(res, { deleted: true });
}
export async function listPublicDesignsAdmin(_req, res) { ok(res, await PublicDesign.find().sort({ order: 1, createdAt: -1 }).lean()); }
export async function createPublicDesign(req, res) {
  if (req.body.images?.length) await FileMetadata.updateMany({ _id: { $in: req.body.images } }, { $set: { visibility: 'public' } });
  const d = await PublicDesign.create(req.body);
  await audit(req, { action: 'public.design_created', module: 'publicContent', entityType: 'PublicDesign', entityId: d._id, summary: `Created public design ${d.title}` });
  created(res, d);
}
export async function updatePublicDesign(req, res) {
  if (req.body.images?.length) await FileMetadata.updateMany({ _id: { $in: req.body.images } }, { $set: { visibility: 'public' } });
  const d = await PublicDesign.findByIdAndUpdate(assertObjectId(req.params.id), req.body, { returnDocument: 'after', runValidators: true });
  if (!d) throw notFound('Design');
  await audit(req, { action: 'public.design_updated', module: 'publicContent', entityType: 'PublicDesign', entityId: d._id, summary: `Updated public design ${d.title}` });
  ok(res, d);
}
export async function deletePublicDesign(req, res) {
  const d = await PublicDesign.findByIdAndDelete(assertObjectId(req.params.id));
  if (!d) throw notFound('Design');
  await audit(req, { action: 'public.design_deleted', module: 'publicContent', entityType: 'PublicDesign', entityId: d._id, summary: `Deleted public design ${d.title}` });
  ok(res, { deleted: true });
}
export async function listTestimonialsAdmin(_req, res) { ok(res, await Testimonial.find().sort({ createdAt: -1 }).lean()); }
export async function createTestimonial(req, res) {
  const t = await Testimonial.create(req.body);
  await audit(req, { action: 'public.testimonial_created', module: 'publicContent', entityType: 'Testimonial', entityId: t._id, summary: `Added testimonial from ${t.customerName}` });
  created(res, t);
}
export async function updateTestimonial(req, res) {
  const t = await Testimonial.findByIdAndUpdate(assertObjectId(req.params.id), req.body, { returnDocument: 'after', runValidators: true });
  if (!t) throw notFound('Testimonial');
  await audit(req, { action: 'public.testimonial_updated', module: 'publicContent', entityType: 'Testimonial', entityId: t._id, summary: `Updated testimonial from ${t.customerName}` });
  ok(res, t);
}
export async function deleteTestimonial(req, res) {
  const t = await Testimonial.findByIdAndDelete(assertObjectId(req.params.id));
  if (!t) throw notFound('Testimonial');
  await audit(req, { action: 'public.testimonial_deleted', module: 'publicContent', entityType: 'Testimonial', entityId: t._id, summary: `Deleted testimonial from ${t.customerName}` });
  ok(res, { deleted: true });
}

// ---------------- Notifications ----------------
export async function listNotifications(req, res) {
  const filter = { user: req.user._id };
  if (req.query.unread === 'true') filter.readAt = null;
  if (req.query.type) filter.type = String(req.query.type);
  const pg = parsePagination(req.query, { defaultLimit: 30 });
  const { items, meta } = await paginate(Notification, filter, pg, { sort: { createdAt: -1 } });
  const unread = await Notification.countDocuments({ user: req.user._id, readAt: null });
  ok(res, items, { ...meta, unread });
}
export async function markNotificationRead(req, res) {
  await Notification.updateOne({ _id: assertObjectId(req.params.id), user: req.user._id }, { $set: { readAt: new Date() } });
  ok(res, { read: true });
}
export async function markAllNotificationsRead(req, res) {
  const r = await Notification.updateMany({ user: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  ok(res, { updated: r.modifiedCount });
}

// ---------------- Files (authenticated streaming) ----------------
const MODULE_PERMS = {
  designs: 'designs:view', site_reports: 'siteOps:view', site_visits: 'siteOps:view', site_issues: 'siteOps:view', stages: 'projects:view',
  expenses: 'expenses:view', enquiries: 'enquiries:view', materials: 'materials:view', supplies: 'materialSupplies:view',
  payments: 'payments:view', documents: 'documents:view', handover: 'projects:view', settings: 'settings:view', public: 'dashboard:view',
  customers: 'customers:view', additional_work: 'siteOps:view', backups: 'backups:manage', invoices: 'invoices:view', estimates: 'estimates:view',
};
export async function streamFile(req, res) {
  const file = await FileMetadata.findById(assertObjectId(req.params.id)).lean();
  if (!file || file.archivedAt) throw notFound('File');
  if (file.visibility !== 'public') {
    const perm = MODULE_PERMS[file.module] || 'documents:view';
    const strict = ['backups', 'payments', 'invoices', 'expenses'].includes(file.module);
    const allowed = hasPermission(req.user, perm) || (!strict && hasPermission(req.user, 'documents:view'));
    if (!allowed) throw new AppError(403, 'You do not have access to this file', undefined, 'FORBIDDEN');
    if (file.project) await assertProjectAccess(req, file.project);
  }
  const stream = await getObjectStream(file);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';
  res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(file.originalName)}"`);
  // SVG/HTML are never accepted at upload, so inline rendering is limited to images/PDF
  stream.on('error', () => { if (!res.headersSent) res.status(404).end(); else res.end(); });
  stream.pipe(res);
}
