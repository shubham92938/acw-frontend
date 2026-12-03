import { Invoice, SiteVisit } from '../models/index.js';
import { getSettings, notifyPermission, notifyUsers } from '../services/core.js';
import { formatINR } from '../utils/money.js';

/**
 * Lightweight in-process scheduler (no Redis/BullMQ needed at ACW's scale).
 * - marks issued / partially paid invoices past due as overdue
 * - creates in-app reminders for invoices due soon and upcoming site visits
 * Each job is idempotent (dedupe keys) so running it repeatedly is safe.
 */
let timer = null;

export async function markOverdueInvoices(now = new Date()) {
  const due = await Invoice.find({ status: { $in: ['issued', 'partially_paid'] }, dueDate: { $lt: now }, outstanding: { $gt: 0 } }).select('_id number outstanding customerSnapshot').lean();
  if (!due.length) return 0;
  await Invoice.updateMany({ _id: { $in: due.map((d) => d._id) } }, { $set: { status: 'overdue' }, $push: { history: { at: now, action: 'marked_overdue', note: 'Due date passed' } } });
  for (const inv of due) {
    await notifyPermission('invoices:view', {
      type: 'overdue', title: `Invoice ${inv.number} is overdue`, priority: 'high',
      message: `${inv.customerSnapshot?.name || 'Customer'} · ${formatINR(inv.outstanding)} outstanding`,
      link: `/billing/invoices/${inv._id}`, entityType: 'Invoice', entityId: inv._id, dedupeKey: `overdue:${inv._id}`,
    });
  }
  return due.length;
}

export async function remindUpcoming(now = new Date()) {
  const settings = await getSettings();
  const days = settings.notifications?.invoiceDueReminderDays ?? 3;
  const until = new Date(now.getTime() + days * 86400_000);
  const soon = await Invoice.find({ status: { $in: ['issued', 'partially_paid'] }, dueDate: { $gte: now, $lte: until } }).select('_id number dueDate outstanding customerSnapshot').lean();
  for (const inv of soon) {
    await notifyPermission('invoices:view', {
      type: 'invoice_due', title: `Invoice ${inv.number} due soon`,
      message: `${inv.customerSnapshot?.name || 'Customer'} · ${formatINR(inv.outstanding)} due ${new Date(inv.dueDate).toLocaleDateString('en-IN')}`,
      link: `/billing/invoices/${inv._id}`, entityType: 'Invoice', entityId: inv._id, dedupeKey: `due:${inv._id}`,
    });
  }
  const hours = settings.notifications?.siteVisitReminderHours ?? 24;
  const visits = await SiteVisit.find({ status: 'scheduled', scheduledAt: { $gte: now, $lte: new Date(now.getTime() + hours * 3600_000) } }).populate('project', 'name').lean();
  for (const v of visits) {
    await notifyUsers([v.visitor, v.createdBy], {
      type: 'site_visit', title: `Upcoming site visit: ${v.project?.name || ''}`,
      message: `${v.purpose} · ${new Date(v.scheduledAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
      link: `/site/visits/${v._id}`, entityType: 'SiteVisit', entityId: v._id, dedupeKey: `visit:${v._id}`,
    });
  }
}

export function startScheduler() {
  const run = async () => {
    try {
      await markOverdueInvoices();
      await remindUpcoming();
    } catch (e) {
      console.error('[scheduler]', e.message);
    }
  };
  setTimeout(run, 5_000).unref();
  timer = setInterval(run, 15 * 60_000);
  timer.unref();
}

export function stopScheduler() {
  if (timer) clearInterval(timer);
}
