import crypto from 'node:crypto';
import { z } from 'zod';
import { Enquiry, FileMetadata, Material, Project, PublicDesign, PublicService, Testimonial } from '../models/index.js';
import { generateNumber, getSettings, notifyPermission, prefixFor } from '../services/core.js';
import { storeUploads } from '../services/files.js';
import { getObjectStream } from '../integrations/storage.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, created, ok } from '../utils/http.js';
import { ENQUIRY_SOURCES } from '../constants/enums.js';

const phone = z.string().trim().transform((v) => v.replace(/[\s()-]/g, '')).pipe(z.string().regex(/^(\+?91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'));
const optional = (max) => z.string().trim().max(max).optional().or(z.literal(''));

export const enquirySchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(160),
  phone,
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(200).optional().or(z.literal('')),
  service: optional(120),
  services: z.array(z.string().trim().max(120)).max(10).optional(),
  projectType: optional(120),
  location: optional(300),
  plotSize: optional(120),
  budgetRange: optional(120),
  description: optional(5000),
  subject: optional(200),
  referenceItem: optional(200),
  preferredContact: z.enum(['phone', 'whatsapp', 'email']).optional(),
  source: z.enum(['quote_form', 'contact_form', 'design_enquiry', 'material_enquiry', 'service_enquiry']).optional(),
  sourcePage: optional(300),
  consent: z.union([z.literal(true), z.literal('true')], { message: 'Please agree to be contacted about your enquiry' }),
  // Spam protection: honeypot field must stay empty; form must not be submitted instantly.
  website: z.string().max(0, 'Spam detected').optional().or(z.literal('')),
  formStartedAt: z.coerce.number().optional(),
});

export const normalizePhone = (p) => String(p || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10);

const publicFileUrl = (id) => (id ? `/api/v1/public/files/${id}` : null);

export async function companyInfo(_req, res) {
  const s = await getSettings();
  const c = s.company || {};
  ok(res, {
    displayName: c.displayName, shortName: c.shortName, legalName: c.legalName, tagline: c.tagline, principal: c.principal,
    phone: c.phone || null, alternatePhone: c.alternatePhone || null, whatsapp: c.whatsapp || null, email: c.email || null,
    address: c.address || {}, businessHours: c.businessHours || null, serviceAreas: c.serviceAreas || null,
    mapEmbedUrl: c.mapEmbedUrl || null, gstin: c.gstin || null, yearEstablished: c.yearEstablished || null,
    logoUrl: c.logoFile ? publicFileUrl(c.logoFile) : null,
    aboutIntro: s.publicSite?.aboutIntro || null, philosophy: s.publicSite?.philosophy || null,
    socialLinks: s.publicSite?.socialLinks || {}, showIndicativePrices: s.publicSite?.showIndicativePrices !== false,
  });
}

export async function listServices(_req, res) {
  const items = await PublicService.find({ published: true }).sort({ order: 1 }).lean();
  ok(res, items.map((s) => ({ ...s, imageUrl: publicFileUrl(s.image) })));
}

export async function getService(req, res) {
  const s = await PublicService.findOne({ slug: String(req.params.slug).toLowerCase(), published: true }).lean();
  if (!s) throw notFound('Service');
  const others = await PublicService.find({ published: true, _id: { $ne: s._id } }).select('slug title shortDescription icon').sort({ order: 1 }).limit(3).lean();
  ok(res, { ...s, imageUrl: publicFileUrl(s.image), related: others });
}

/** Only explicitly published projects, exposing only marketing-safe fields. */
function toPublicProject(p) {
  const pp = p.publicProfile || {};
  return {
    _id: p._id,
    title: pp.title || p.name,
    summary: pp.summary || '',
    category: pp.category || p.projectType,
    location: pp.location || p.city || '',
    configuration: p.configuration || '',
    builtUpArea: p.builtUpArea || '',
    highlights: pp.highlights || [],
    status: pp.showStatus === false ? null : (['completed', 'handed_over'].includes(p.status) ? 'Completed' : 'Ongoing'),
    year: p.actualCompletionDate ? new Date(p.actualCompletionDate).getFullYear() : null,
    coverUrl: publicFileUrl(pp.coverImage),
    gallery: (pp.gallery || []).map(publicFileUrl),
  };
}

export async function listProjects(req, res) {
  const s = await getSettings();
  if (s.publicSite?.portfolioMode === 'hidden') return ok(res, []);
  const filter = { isPublic: true, archivedAt: null, status: { $ne: 'cancelled' } };
  const items = await Project.find(filter).select('name projectType city configuration builtUpArea status actualCompletionDate publicProfile').sort({ updatedAt: -1 }).lean();
  let out = items.map(toPublicProject);
  if (req.query.status === 'completed') out = out.filter((p) => p.status === 'Completed');
  if (req.query.status === 'ongoing') out = out.filter((p) => p.status === 'Ongoing');
  if (req.query.category) out = out.filter((p) => p.category === req.query.category);
  ok(res, out);
}

export async function getProject(req, res) {
  const s = await getSettings();
  if (s.publicSite?.portfolioMode === 'hidden') throw notFound('Project');
  const p = await Project.findOne({ _id: assertObjectId(req.params.id), isPublic: true, archivedAt: null }).select('name projectType city configuration builtUpArea status actualCompletionDate publicProfile').lean();
  if (!p) throw notFound('Project');
  ok(res, toPublicProject(p));
}

export async function listDesigns(req, res) {
  const filter = { published: true };
  if (req.query.style) filter.style = String(req.query.style);
  if (req.query.category) filter.category = String(req.query.category);
  const items = await PublicDesign.find(filter).sort({ featured: -1, order: 1, createdAt: -1 }).lean();
  ok(res, items.map((d) => ({ ...d, imageUrls: (d.images || []).map(publicFileUrl), images: undefined })));
}

/** Public material catalogue — informational only, never inventory or stock. */
export async function listMaterials(req, res) {
  const s = await getSettings();
  const showPrices = s.publicSite?.showIndicativePrices !== false;
  const filter = { showOnPublicSite: true, status: 'active' };
  if (req.query.category) filter.category = String(req.query.category);
  const items = await Material.find(filter).select('name category description brand grade unit image publicIndicativePrice').sort({ category: 1, name: 1 }).lean();
  ok(res, items.map((m) => ({
    _id: m._id, name: m.name, category: m.category, description: m.description, brand: m.brand, grade: m.grade, unit: m.unit,
    imageUrl: publicFileUrl(m.image),
    indicativePrice: showPrices && m.publicIndicativePrice ? m.publicIndicativePrice : null,
  })));
}

export async function listTestimonials(_req, res) {
  const items = await Testimonial.find({ published: true, consentConfirmed: true }).select('customerName location projectLabel quote').sort({ createdAt: -1 }).limit(12).lean();
  ok(res, items);
}

export async function publicFile(req, res) {
  const file = await FileMetadata.findOne({ _id: assertObjectId(req.params.id), visibility: 'public', archivedAt: null }).lean();
  if (!file || !file.mimeType.startsWith('image/')) throw notFound('File');
  const stream = await getObjectStream(file);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  stream.on('error', () => res.status(404).end());
  stream.pipe(res);
}

export async function submitEnquiry(req, res) {
  let body = req.body;
  if (typeof body.services === 'string') { try { body = { ...body, services: JSON.parse(body.services) }; } catch { body = { ...body, services: [body.services] }; } }
  const data = enquirySchema.parse(body);
  if (data.formStartedAt && Date.now() - data.formStartedAt < 2500) {
    throw new AppError(400, 'The form was submitted too quickly. Please try again.', undefined, 'SPAM_SUSPECTED');
  }
  const phoneNormalized = normalizePhone(data.phone);
  // Duplicate-submission guard: same phone within 2 minutes returns the earlier reference
  const recent = await Enquiry.findOne({ phoneNormalized, submittedAt: { $gt: new Date(Date.now() - 2 * 60_000) } }).lean();
  if (recent) return ok(res, { reference: recent.reference, duplicate: true });

  const reference = await generateNumber(await prefixFor('enquiry'), { padding: 4 });
  const source = ENQUIRY_SOURCES.includes(data.source) ? data.source : 'quote_form';
  const enquiry = await Enquiry.create({
    reference,
    name: data.name,
    phone: data.phone,
    phoneNormalized,
    email: data.email || undefined,
    service: data.service || data.services?.[0],
    services: data.services,
    projectType: data.projectType,
    location: data.location,
    plotSize: data.plotSize,
    budgetRange: data.budgetRange,
    description: data.description,
    subject: data.subject,
    referenceItem: data.referenceItem,
    preferredContact: data.preferredContact || 'phone',
    source,
    sourcePage: data.sourcePage,
    ipHash: crypto.createHash('sha256').update(`${req.ip}|acw`).digest('hex').slice(0, 32),
    userAgent: req.get('user-agent')?.slice(0, 400),
  });
  if (req.files?.length) {
    const files = await storeUploads(req.files.slice(0, 5), { module: 'enquiries', entityType: 'Enquiry', entityId: enquiry._id, category: 'reference', uploadedVia: 'public_form' }, { kind: 'document' });
    enquiry.attachments = files.map((f) => f._id);
    await enquiry.save();
  }
  const settings = await getSettings();
  if (settings.notifications?.notifyNewEnquiry !== false) {
    await notifyPermission('enquiries:view', {
      type: 'enquiry', title: `New enquiry ${reference}`, priority: 'high',
      message: `${data.name} · ${data.service || data.services?.join(', ') || data.subject || 'General enquiry'}`,
      link: `/enquiries/${enquiry._id}`, entityType: 'Enquiry', entityId: enquiry._id,
    });
  }
  created(res, { reference });
}
