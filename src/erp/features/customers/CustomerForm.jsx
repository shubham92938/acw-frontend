import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { Field, Input, Textarea } from '@erp/components/ui/primitives';
import { EnumSelect, UserSelect } from '@erp/components/shared/pickers';
import { applyServerErrors, useApiMutation } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api } from '@erp/lib/api';
import { isoDay, toRupeeInput } from '@erp/lib/format';
import { qs } from '@erp/lib/utils';

export const CUSTOMER_SOURCES = ['website', 'referral', 'walk_in', 'phone', 'social_media', 'repeat', 'other'];
export const CUSTOMER_STATUSES = ['lead', 'active', 'inactive'];

const schema = z.object({
  name: z.string().trim().min(2, 'Customer name is required').max(160),
  phone: z.string().trim().regex(/^[+\d\s()-]{10,20}$/, 'Enter a valid phone number'),
  alternatePhone: z.string().trim().regex(/^[+\d\s()-]{10,20}$/, 'Enter a valid phone number').or(z.literal('')),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')),
  address: z.object({ line1: z.string().max(300), city: z.string().max(100), state: z.string().max(100), pincode: z.string().regex(/^\d{6}$/, 'PIN code must be 6 digits').or(z.literal('')) }),
  gstin: z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, 'GSTIN must be 15 characters').or(z.literal('')),
  source: z.string(), status: z.string(), assignedManager: z.string(),
  openingBalance: z.string().regex(/^-?\d+(\.\d{1,2})?$/, 'Enter an amount in rupees').or(z.literal('')),
  openingBalanceDate: z.string(), notes: z.string().max(4000),
});

const toForm = (c = {}) => ({
  name: c.name || '', phone: c.phone || '', alternatePhone: c.alternatePhone || '', email: c.email || '',
  address: { line1: c.address?.line1 || '', city: c.address?.city || '', state: c.address?.state || 'Madhya Pradesh', pincode: c.address?.pincode || '' },
  gstin: c.gstin || '', source: c.source || 'other', status: c.status === 'archived' ? 'inactive' : c.status || 'active', assignedManager: c.assignedManager?._id || c.assignedManager || '',
  openingBalance: toRupeeInput(c.openingBalance), openingBalanceDate: c.openingBalanceDate ? isoDay(c.openingBalanceDate) : '', notes: c.notes || '',
});

/** Create / edit customer. Duplicate phone/email is checked live and enforced again on the server. */
export function CustomerFormDialog({ open, onOpenChange, customer, onSaved }) {
  const editing = Boolean(customer?._id);
  const { can } = useAuth();
  const finance = can('invoices:view', 'payments:view', 'ledger:view');
  const { register, handleSubmit, watch, setError, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: toForm(customer) });
  const [dups, setDups] = useState([]);
  const [confirmDup, setConfirmDup] = useState(false);
  const phone = watch('phone');
  const email = watch('email');

  useEffect(() => {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.length < 10 && !/^\S+@\S+\.\S+$/.test(email || '')) { setDups([]); return undefined; }
    const t = setTimeout(() => {
      api(`/customers/duplicates${qs({ phone: digits.length >= 10 ? phone : undefined, email: /^\S+@\S+\.\S+$/.test(email || '') ? email : undefined, excludeId: customer?._id })}`)
        .then((d) => { setDups(d || []); setConfirmDup(false); }).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [phone, email, customer?._id]);

  const m = useApiMutation((body) => (editing ? api(`/customers/${customer._id}`, { method: 'PATCH', body }) : api('/customers', { method: 'POST', body })), {
    invalidate: ['customers', ['customer', customer?._id], 'options'],
    success: (c) => (editing ? 'Customer updated' : `Customer ${c.code} created`),
    onSuccess: (c) => { onOpenChange(false); onSaved?.(c); },
    onError: (e) => { applyServerErrors(e, setError); if (e.code === 'POSSIBLE_DUPLICATE') { setDups(e.details?.duplicates || []); return true; } return false; },
  });

  const submit = (v) => {
    const body = { ...v, assignedManager: v.assignedManager || undefined, openingBalanceDate: v.openingBalanceDate || undefined };
    if (!finance) { delete body.openingBalance; delete body.openingBalanceDate; }
    if (!editing && dups.length) body.confirmDuplicate = confirmDup;
    m.mutate(body);
  };
  const blocked = !editing && dups.length > 0 && !confirmDup;

  return (
    <Modal open={open} onOpenChange={onOpenChange} size="lg" title={editing ? `Edit ${customer.name}` : 'New customer'} description={editing ? customer.code : 'Customers are private ERP records — they never get a login or portal.'}
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" form="customer-form" loading={m.isPending} disabled={blocked}>{editing ? 'Save changes' : 'Create customer'}</Button></>}>
      <form id="customer-form" noValidate onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="c-name" required error={errors.name?.message} className="sm:col-span-2"><Input id="c-name" autoComplete="off" {...register('name')} /></Field>
        <Field label="Mobile" htmlFor="c-phone" required error={errors.phone?.message}><Input id="c-phone" type="tel" {...register('phone')} /></Field>
        <Field label="Alternate phone" htmlFor="c-alt" error={errors.alternatePhone?.message}><Input id="c-alt" type="tel" {...register('alternatePhone')} /></Field>
        <Field label="Email" htmlFor="c-email" error={errors.email?.message} className="sm:col-span-2"><Input id="c-email" type="email" {...register('email')} /></Field>

        {dups.length > 0 && (
          <div role="alert" className="rounded-xl border border-warning/30 bg-amber-50 p-3.5 text-sm sm:col-span-2">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-warning" />Possible duplicate</p>
            <ul className="mt-1.5 space-y-0.5 text-charcoal/80">{dups.map((d) => <li key={d._id}><Link to={`/customers/${d._id}`} target="_blank" className="font-semibold text-primary hover:underline">{d.name}</Link> · {d.code} · {d.phone}{d.email ? ` · ${d.email}` : ''}</li>)}</ul>
            {!editing && <label className="mt-2.5 flex items-center gap-2 font-medium"><input type="checkbox" className="size-4 accent-[#174C3C]" checked={confirmDup} onChange={(e) => setConfirmDup(e.target.checked)} />This is a different person — create anyway</label>}
          </div>
        )}

        <Field label="Address" htmlFor="c-line1" className="sm:col-span-2"><Input id="c-line1" {...register('address.line1')} /></Field>
        <Field label="City" htmlFor="c-city"><Input id="c-city" {...register('address.city')} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="State" htmlFor="c-state"><Input id="c-state" {...register('address.state')} /></Field>
          <Field label="PIN code" htmlFor="c-pin" error={errors.address?.pincode?.message}><Input id="c-pin" inputMode="numeric" maxLength={6} {...register('address.pincode')} /></Field>
        </div>
        <Field label="GSTIN" htmlFor="c-gst" error={errors.gstin?.message} hint="Optional — for B2B invoices"><Input id="c-gst" className="uppercase" maxLength={15} {...register('gstin')} /></Field>
        <Field label="Source" htmlFor="c-src"><EnumSelect id="c-src" options={CUSTOMER_SOURCES} {...register('source')} /></Field>
        <Field label="Status" htmlFor="c-status"><EnumSelect id="c-status" options={CUSTOMER_STATUSES} {...register('status')} /></Field>
        <Field label="Relationship manager" htmlFor="c-mgr"><UserSelect id="c-mgr" placeholder="None" {...register('assignedManager')} /></Field>
        {finance && (
          <>
            <Field label="Opening balance (₹)" htmlFor="c-ob" error={errors.openingBalance?.message} hint="Amount the customer already owed before using the ERP"><Input id="c-ob" inputMode="decimal" placeholder="0" {...register('openingBalance')} /></Field>
            <Field label="Opening balance date" htmlFor="c-obd"><Input id="c-obd" type="date" {...register('openingBalanceDate')} /></Field>
          </>
        )}
        <Field label="Internal notes" htmlFor="c-notes" className="sm:col-span-2"><Textarea id="c-notes" rows={3} {...register('notes')} /></Field>
      </form>
    </Modal>
  );
}
