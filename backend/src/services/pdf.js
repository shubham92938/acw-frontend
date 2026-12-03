import PDFDocument from 'pdfkit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatINR } from '../utils/money.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.resolve(__dirname, '../templates/fonts');
const C = { primary: '#174C3C', charcoal: '#202923', muted: '#6B746F', border: '#E5E9E5', soft: '#DCEBE3', bg: '#F6F7F4', danger: '#DC2626' };

const amt = (p) => formatINR(p, { symbol: false });
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—');
const qty = (m) => (m / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const pct = (bp) => `${(bp / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

function createDoc(title) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: title, Author: 'ACW — Ajay Construction Works', Creator: 'ACW ERP' }, bufferPages: true });
  doc.registerFont('Body', path.join(FONT_DIR, 'inter-latin-400-normal.woff'));
  doc.registerFont('Semi', path.join(FONT_DIR, 'inter-latin-600-normal.woff'));
  doc.registerFont('Head', path.join(FONT_DIR, 'manrope-latin-700-normal.woff'));
  doc.font('Body').fontSize(9).fillColor(C.charcoal);
  return doc;
}

function header(doc, company, { title, number, meta = [] }) {
  const c = company || {};
  doc.roundedRect(40, 40, 34, 34, 6).fill(C.primary);
  doc.fillColor('#FFFFFF').font('Head').fontSize(11).text(c.shortName || 'ACW', 40, 51, { width: 34, align: 'center' });
  doc.fillColor(C.charcoal).font('Head').fontSize(13).text(c.displayName || 'ACW — Ajay Construction Works', 84, 42, { width: 280 });
  const addr = [c.address?.line1, c.address?.city, c.address?.state, c.address?.pincode].filter(Boolean).join(', ');
  doc.font('Body').fontSize(8).fillColor(C.muted).text([addr, [c.phone, c.email].filter(Boolean).join(' · '), c.gstin ? `GSTIN: ${c.gstin}` : null].filter(Boolean).join('\n') || ' ', 84, 60, { width: 280 });
  doc.font('Head').fontSize(16).fillColor(C.primary).text(title, 340, 42, { width: 215, align: 'right' });
  doc.font('Semi').fontSize(9).fillColor(C.charcoal).text(number || '', 340, 62, { width: 215, align: 'right' });
  let y = 76;
  for (const [k, v] of meta) {
    doc.font('Body').fontSize(8).fillColor(C.muted).text(`${k}: `, 340, y, { width: 215, align: 'right', continued: false });
    doc.font('Semi').fillColor(C.charcoal).text(String(v), 340, y + 10, { width: 215, align: 'right' });
    y += 22;
  }
  const bottom = Math.max(y, 110);
  doc.moveTo(40, bottom).lineTo(555, bottom).strokeColor(C.border).lineWidth(1).stroke();
  return bottom + 12;
}

function partyBlock(doc, y, left, right) {
  const box = (x, label, lines) => {
    doc.font('Semi').fontSize(7.5).fillColor(C.muted).text(label.toUpperCase(), x, y, { width: 240, characterSpacing: 0.5 });
    doc.font('Semi').fontSize(10).fillColor(C.charcoal).text(lines[0] || '—', x, y + 12, { width: 240 });
    doc.font('Body').fontSize(8.5).fillColor(C.muted).text(lines.slice(1).filter(Boolean).join('\n') || ' ', x, y + 26, { width: 240 });
  };
  box(40, left.label, left.lines);
  if (right) box(315, right.label, right.lines);
  return y + 78;
}

/** Renders a table; columns: [{ label, width, align, value(row) }]. Handles page breaks and repeats headers. */
function table(doc, y, columns, rows) {
  const drawHead = (yy) => {
    doc.rect(40, yy, 515, 20).fill(C.bg);
    let x = 40;
    doc.font('Semi').fontSize(7.5).fillColor(C.muted);
    for (const c of columns) { doc.text(c.label.toUpperCase(), x + 6, yy + 6, { width: c.width - 12, align: c.align || 'left', characterSpacing: 0.3 }); x += c.width; }
    return yy + 24;
  };
  y = drawHead(y);
  doc.font('Body').fontSize(8.5).fillColor(C.charcoal);
  for (const r of rows) {
    const heights = columns.map((c) => doc.heightOfString(String(c.value(r) ?? ''), { width: c.width - 12 }));
    const h = Math.max(...heights, 10) + 8;
    if (y + h > 760) { doc.addPage(); y = drawHead(50); doc.font('Body').fontSize(8.5).fillColor(C.charcoal); }
    let x = 40;
    for (const c of columns) { doc.font(c.bold ? 'Semi' : 'Body').text(String(c.value(r) ?? ''), x + 6, y + 2, { width: c.width - 12, align: c.align || 'left' }); x += c.width; }
    y += h;
    doc.moveTo(40, y - 3).lineTo(555, y - 3).strokeColor(C.border).lineWidth(0.5).stroke();
  }
  return y + 4;
}

function totalsBlock(doc, y, rows) {
  if (y + rows.length * 18 + 20 > 770) { doc.addPage(); y = 50; }
  for (const [label, value, strong] of rows) {
    if (strong) { doc.rect(335, y - 3, 220, 22).fill(C.soft); }
    doc.font(strong ? 'Head' : 'Body').fontSize(strong ? 11 : 9).fillColor(strong ? C.primary : C.charcoal);
    doc.text(label, 345, y + (strong ? 2 : 0), { width: 110 });
    doc.text(value, 445, y + (strong ? 2 : 0), { width: 100, align: 'right' });
    y += strong ? 26 : 16;
  }
  return y + 6;
}

function textSection(doc, y, label, text) {
  if (!text) return y;
  if (y > 700) { doc.addPage(); y = 50; }
  doc.font('Semi').fontSize(8).fillColor(C.muted).text(label.toUpperCase(), 40, y, { characterSpacing: 0.4 });
  doc.font('Body').fontSize(8.5).fillColor(C.charcoal).text(text, 40, y + 12, { width: 515 });
  return doc.y + 12;
}

function footer(doc, text) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.font('Body').fontSize(7.5).fillColor(C.muted);
    doc.text(`${text || 'This is a computer-generated document.'}   ·   Page ${i + 1} of ${range.count}`, 40, 805, { width: 515, align: 'center', lineBreak: false });
  }
}

function finish(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

const lineColumns = (showSection = false) => [
  { label: '#', width: 26, value: (r) => r._i },
  { label: 'Description', width: showSection ? 175 : 205, value: (r) => `${r.description}${r.reference ? `\n${r.reference}` : ''}` },
  ...(showSection ? [{ label: 'Section', width: 60, value: (r) => (r.section || '').replace(/_/g, ' ') }] : []),
  { label: 'Qty', width: 50, align: 'right', value: (r) => qty(r.qtyMilli) },
  { label: 'Unit', width: 34, value: (r) => r.unit || '' },
  { label: 'Rate', width: 64, align: 'right', value: (r) => amt(r.rate) },
  { label: 'Tax', width: 36, align: 'right', value: (r) => pct(r.taxBp) },
  { label: 'Amount (INR)', width: showSection ? 70 : 100, align: 'right', bold: true, value: (r) => amt(r.total) },
];

export async function invoicePdf(inv, settings) {
  const company = inv.companySnapshot || settings.company;
  const doc = createDoc(`Invoice ${inv.number || inv.draftRef}`);
  const titleMap = { material: 'Material Invoice', labour: 'Labour Invoice', design: 'Design Invoice', service: 'Service Invoice', additional: 'Additional Work Invoice' };
  let y = header(doc, company, {
    title: inv.status === 'draft' ? `DRAFT — ${titleMap[inv.category]}` : titleMap[inv.category],
    number: inv.number || inv.draftRef,
    meta: [['Invoice date', fmtDate(inv.invoiceDate)], ['Due date', fmtDate(inv.dueDate)]],
  });
  const cs = inv.customerSnapshot || {};
  y = partyBlock(doc, y, { label: 'Billed to', lines: [cs.name, cs.address, cs.phone, cs.gstin ? `GSTIN: ${cs.gstin}` : null] },
    inv.projectSnapshot ? { label: 'Project / Site', lines: [inv.projectSnapshot.name, inv.projectSnapshot.code, inv.projectSnapshot.siteAddress] } : null);
  if (inv.billingPeriod?.from) { doc.font('Body').fontSize(8.5).fillColor(C.muted).text(`Billing period: ${fmtDate(inv.billingPeriod.from)} – ${fmtDate(inv.billingPeriod.to)}`, 40, y - 8); y += 8; }
  y = table(doc, y, lineColumns(), inv.items.map((l, i) => ({ ...l, _i: i + 1 })));
  const tax = inv.companySnapshot?.tax || settings.tax || {};
  const rows = [['Subtotal', amt(inv.totals.subtotal)]];
  if (inv.totals.discountTotal) rows.push(['Discount', `- ${amt(inv.totals.discountTotal)}`]);
  if (inv.totals.taxTotal) {
    if (tax.intraState !== false) { const half = Math.floor(inv.totals.taxTotal / 2); rows.push(['CGST', amt(half)], ['SGST', amt(inv.totals.taxTotal - half)]); } else rows.push(['IGST', amt(inv.totals.taxTotal)]);
  }
  rows.push(['Grand total (INR)', amt(inv.totals.grandTotal), true]);
  if (inv.amountPaid) rows.push(['Paid', amt(inv.amountPaid)]);
  if (inv.creditedAmount) rows.push(['Credited', amt(inv.creditedAmount)]);
  if (inv.status !== 'draft') rows.push(['Balance due', amt(inv.outstanding)]);
  y = totalsBlock(doc, y + 6, rows);
  const bank = inv.companySnapshot?.bank || settings.bank || {};
  if (bank.accountNumber || bank.upiId) y = textSection(doc, y, 'Payment details', [bank.bankName && `Bank: ${bank.bankName}${bank.branch ? `, ${bank.branch}` : ''}`, bank.accountHolder && `Account name: ${bank.accountHolder}`, bank.accountNumber && `A/c no: ${bank.accountNumber}`, bank.ifsc && `IFSC: ${bank.ifsc}`, bank.upiId && `UPI: ${bank.upiId}`].filter(Boolean).join('\n'));
  y = textSection(doc, y, 'Notes', inv.notes);
  y = textSection(doc, y, 'Terms & conditions', inv.terms);
  if (inv.status === 'cancelled') { doc.save().rotate(-30, { origin: [300, 420] }).font('Head').fontSize(64).fillColor(C.danger).opacity(0.15).text('CANCELLED', 90, 380).restore(); }
  footer(doc, inv.companySnapshot?.pdfFooter || settings.documents?.pdfFooter);
  return finish(doc);
}

export async function estimatePdf(est, version, settings) {
  const doc = createDoc(`Estimate ${est.number}`);
  let y = header(doc, settings.company, { title: 'Estimate / Quotation', number: `${est.number} · v${version.version}`, meta: [['Date', fmtDate(version.issueDate || version.createdAt)], ['Valid until', fmtDate(version.validUntil)]] });
  const cs = est.customerSnapshot || {};
  y = partyBlock(doc, y, { label: 'Prepared for', lines: [cs.name, cs.address, cs.phone] }, est.project ? { label: 'Project', lines: [est.project.name, est.project.code, est.project.siteAddress] } : { label: 'Subject', lines: [est.title] });
  doc.font('Head').fontSize(11).fillColor(C.charcoal).text(est.title, 40, y - 6); y += 14;
  y = table(doc, y, lineColumns(true), version.items.map((l, i) => ({ ...l, _i: i + 1 })));
  const sections = {};
  for (const l of version.items) { const k = (l.section || 'other').replace(/_/g, ' '); sections[k] = (sections[k] || 0) + l.total; }
  const rows = Object.entries(sections).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), amt(v)]);
  if (version.totals.taxTotal) rows.push(['Tax', amt(version.totals.taxTotal)]);
  rows.push(['Estimated total (INR)', amt(version.totals.grandTotal), true]);
  y = totalsBlock(doc, y + 6, rows);
  y = textSection(doc, y, 'Notes', version.notes);
  y = textSection(doc, y, 'Terms & conditions', version.terms);
  footer(doc, settings.documents?.pdfFooter);
  return finish(doc);
}

export async function receiptPdf(p, settings) {
  const doc = createDoc(`Receipt ${p.receiptNumber}`);
  let y = header(doc, settings.company, { title: 'Payment Receipt', number: p.receiptNumber, meta: [['Date', fmtDate(p.date)], ['Method', p.method.replace('_', ' ').toUpperCase()]] });
  const cs = p.customerSnapshot || {};
  y = partyBlock(doc, y, { label: 'Received from', lines: [cs.name, cs.code, cs.phone] }, p.project ? { label: 'Project', lines: [p.project.name, p.project.code] } : null);
  doc.rect(40, y - 6, 515, 50).fill(C.soft);
  doc.font('Semi').fontSize(9).fillColor(C.muted).text('AMOUNT RECEIVED (INR)', 56, y + 4);
  doc.font('Head').fontSize(20).fillColor(C.primary).text(amt(p.amount), 56, y + 16);
  if (p.reference) doc.font('Body').fontSize(9).fillColor(C.charcoal).text(`Reference: ${p.reference}`, 320, y + 18, { width: 220, align: 'right' });
  y += 60;
  if (p.allocations?.length) {
    y = table(doc, y, [
      { label: 'Invoice', width: 200, value: (r) => r.invoiceNumber },
      { label: 'Allocated on', width: 155, value: (r) => fmtDate(r.allocatedAt) },
      { label: 'Amount (INR)', width: 160, align: 'right', bold: true, value: (r) => amt(r.amount) },
    ], p.allocations);
  }
  if (p.unallocatedAmount > 0) y = textSection(doc, y + 4, 'Advance', `INR ${amt(p.unallocatedAmount)} is held as an advance and will be adjusted against future invoices.`);
  y = textSection(doc, y, 'Notes', p.notes);
  if (p.status === 'voided') { doc.save().rotate(-30, { origin: [300, 420] }).font('Head').fontSize(64).fillColor(C.danger).opacity(0.15).text('VOID', 200, 380).restore(); }
  doc.font('Body').fontSize(8.5).fillColor(C.muted).text('Authorised signatory', 400, Math.max(y + 30, 650), { width: 155, align: 'right' });
  footer(doc, settings.documents?.pdfFooter);
  return finish(doc);
}

export async function ledgerPdf(ledger, settings, { from, to } = {}) {
  const doc = createDoc(`Statement ${ledger.customer.code}`);
  let y = header(doc, settings.company, { title: 'Customer Statement', number: ledger.customer.code, meta: [['Period', `${from ? fmtDate(from) : 'Start'} – ${to ? fmtDate(to) : fmtDate(new Date())}`]] });
  y = partyBlock(doc, y, { label: 'Customer', lines: [ledger.customer.name, ledger.customer.phone, ledger.customer.email] });
  y = table(doc, y, [
    { label: 'Date', width: 70, value: (r) => fmtDate(r.date) },
    { label: 'Reference', width: 85, value: (r) => r.ref },
    { label: 'Description', width: 170, value: (r) => r.description },
    { label: 'Debit', width: 62, align: 'right', value: (r) => (r.debit ? amt(r.debit) : '') },
    { label: 'Credit', width: 62, align: 'right', value: (r) => (r.credit ? amt(r.credit) : '') },
    { label: 'Balance', width: 66, align: 'right', bold: true, value: (r) => amt(r.balance) },
  ], [...(ledger.openingBalance ? [{ date: from, ref: '', description: 'Balance brought forward', debit: 0, credit: 0, balance: ledger.openingBalance }] : []), ...ledger.entries]);
  totalsBlock(doc, y + 6, [['Total debits', amt(ledger.totals.debit)], ['Total credits', amt(ledger.totals.credit)], ['Closing balance (INR)', amt(ledger.closingBalance), true]]);
  footer(doc, settings.documents?.pdfFooter);
  return finish(doc);
}

export async function dprPdf(d, settings, { includeInternal = false } = {}) {
  const doc = createDoc(`Daily report ${d.code}`);
  let y = header(doc, settings.company, { title: 'Daily Site Report', number: d.code, meta: [['Date', fmtDate(d.date)], ['Status', d.status.replace('_', ' ')]] });
  y = partyBlock(doc, y, { label: 'Project', lines: [d.project?.name, d.project?.code, d.project?.siteAddress] }, { label: 'Prepared by', lines: [d.createdBy?.name, d.weather ? `Weather: ${d.weather}` : null, d.stage ? `Stage: ${d.stage.name}` : null] });
  y = textSection(doc, y, 'Work completed', d.workCompleted);
  y = textSection(doc, y, 'Work location / quantity', [d.workLocation, d.workQuantity].filter(Boolean).join(' · '));
  y = textSection(doc, y, 'Labour', [d.labourCount ? `${d.labourCount} workers` : null, d.workHours ? `${d.workHours} hours` : null, d.labourSummary, includeInternal && d.labourCost ? `Labour cost: INR ${amt(d.labourCost)}` : null].filter(Boolean).join(' · '));
  y = textSection(doc, y, 'Materials used', d.materialsUsed);
  y = textSection(doc, y, 'Deliveries received', d.deliveriesReceived);
  y = textSection(doc, y, 'Observations', d.observations);
  y = textSection(doc, y, 'Issues', d.issues);
  y = textSection(doc, y, 'Plan for next day', d.nextDayPlan);
  if (d.photos?.length) textSection(doc, y, 'Photos', `${d.photos.length} photo(s) attached in the ERP.`);
  footer(doc, settings.documents?.pdfFooter);
  return finish(doc);
}

export async function tablePdf(title, subtitle, columns, rows, settings) {
  const doc = createDoc(title);
  let y = header(doc, settings.company, { title, number: subtitle || fmtDate(new Date()) });
  y = table(doc, y, columns, rows);
  footer(doc, settings.documents?.pdfFooter);
  return finish(doc);
}

export function sendPdf(res, filename, buffer, { inline = true } = {}) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${filename.replace(/[^\w.-]/g, '_')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buffer);
}
