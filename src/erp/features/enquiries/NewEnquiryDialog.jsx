import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { Field, Input, Textarea } from '@erp/components/ui/primitives';
import { EnumSelect, UserSelect } from '@erp/components/shared/pickers';
import { applyServerErrors, useApiMutation } from '@erp/hooks/useApi';
import { api } from '@erp/lib/api';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter the contact name'),
  phone: z.string().trim().regex(/^[+\d\s()-]{10,20}$/, 'Enter a valid phone number'),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')),
  service: z.string().optional(), location: z.string().optional(), plotSize: z.string().optional(), budgetRange: z.string().optional(),
  description: z.string().max(5000).optional(), source: z.string(), assignedTo: z.string().optional(),
});

export function NewEnquiryDialog({ open, onOpenChange, onCreated }) {
  const { register, handleSubmit, setError, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: { source: 'phone', email: '' } });
  const m = useApiMutation((body) => api('/enquiries', { method: 'POST', body }), { invalidate: ['enquiries', 'dashboard', 'enquiry-count'], success: (e) => `Enquiry ${e.reference} recorded`, onSuccess: (e) => { onOpenChange(false); onCreated?.(e); }, onError: (e) => applyServerErrors(e, setError) });
  return (
    <Modal open={open} onOpenChange={onOpenChange} size="lg" title="Record enquiry" description="For enquiries received by phone, walk-in or referral."
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" form="new-enquiry" loading={m.isPending}>Save enquiry</Button></>}>
      <form id="new-enquiry" noValidate onSubmit={handleSubmit((v) => m.mutate(v))} className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact name" htmlFor="ne-name" required error={errors.name?.message}><Input id="ne-name" {...register('name')} /></Field>
        <Field label="Phone" htmlFor="ne-phone" required error={errors.phone?.message}><Input id="ne-phone" type="tel" {...register('phone')} /></Field>
        <Field label="Email" htmlFor="ne-email" error={errors.email?.message}><Input id="ne-email" type="email" {...register('email')} /></Field>
        <Field label="Source" htmlFor="ne-source"><EnumSelect id="ne-source" options={['phone', 'walk_in', 'referral', 'other']} {...register('source')} /></Field>
        <Field label="Service / requirement" htmlFor="ne-service"><Input id="ne-service" placeholder="e.g. Residential construction" {...register('service')} /></Field>
        <Field label="Location" htmlFor="ne-loc"><Input id="ne-loc" {...register('location')} /></Field>
        <Field label="Plot size" htmlFor="ne-plot"><Input id="ne-plot" placeholder="e.g. 30×40 ft" {...register('plotSize')} /></Field>
        <Field label="Budget range" htmlFor="ne-budget"><Input id="ne-budget" {...register('budgetRange')} /></Field>
        <Field label="Assign to" htmlFor="ne-assign" className="sm:col-span-2"><UserSelect id="ne-assign" {...register('assignedTo')} /></Field>
        <Field label="Details" htmlFor="ne-desc" className="sm:col-span-2"><Textarea id="ne-desc" rows={3} {...register('description')} /></Field>
      </form>
    </Modal>
  );
}
