import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Clock, Loader2, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { PageHero } from '@site/components/layout/PageHero';
import { usePageTitle } from '@site/components/layout/Layout';
import { formatAddress } from '@site/components/layout/Footer';
import { Button } from '@site/components/ui/button';
import { Card, Field, Input, Textarea } from '@site/components/ui/primitives';
import { useCompany } from '@site/hooks/usePublic';
import { api } from '@site/lib/api';
import { buildFormData, emailSchema, phoneSchema } from '@site/lib/enquiry';

const schema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(160),
  phone: phoneSchema,
  email: emailSchema,
  subject: z.string().trim().min(2, 'Please add a subject').max(200),
  description: z.string().trim().min(5, 'Please write a short message').max(5000),
  consent: z.literal(true, { message: 'Please agree to be contacted' }),
  website: z.string().max(0).optional(),
});

export default function Contact() {
  usePageTitle('Contact');
  const { data: c } = useCompany();
  const startedAt = useRef(Date.now());
  const [ref, setRef] = useState(null);
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: { name: '', phone: '', email: '', subject: '', description: '', consent: false, website: '' } });
  const send = useMutation({
    mutationFn: (v) => api('/public/enquiries', { method: 'POST', body: buildFormData({ ...v, source: 'contact_form', sourcePage: '/contact', formStartedAt: startedAt.current }) }),
    onSuccess: (d) => { setRef(d.reference); reset(); },
    onError: (e) => toast.error(e.status === 429 ? 'Too many messages. Please try again later.' : e.message),
  });
  const address = formatAddress(c?.address);
  const wa = (c?.whatsapp || '').replace(/\D/g, '');
  const items = [
    c?.phone && { icon: Phone, label: 'Phone', value: c.phone, href: `tel:${c.phone.replace(/\s/g, '')}` },
    wa && { icon: MessageCircle, label: 'WhatsApp', value: c.whatsapp, href: `https://wa.me/${wa.length === 10 ? `91${wa}` : wa}` },
    c?.email && { icon: Mail, label: 'Email', value: c.email, href: `mailto:${c.email}` },
    address && { icon: MapPin, label: 'Office', value: address },
    c?.businessHours && { icon: Clock, label: 'Business hours', value: c.businessHours },
  ].filter(Boolean);

  return (
    <>
      <PageHero crumbs={[{ label: 'Contact' }]} eyebrow="Get in touch" title="Contact ACW — Ajay Construction Works" description="Questions about a project, a site visit or material supply? Send us a message and our team will respond." />
      <section className="container-acw grid gap-6 py-12 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-5">
          <Card className="divide-y divide-line">
            {items.length === 0 && <p className="p-6 text-sm text-muted">Contact details will appear here once they are added in the ERP settings. You can still send us a message using the form.</p>}
            {items.map((it) => (
              <div key={it.label} className="flex gap-4 p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-soft text-primary"><it.icon className="size-5" aria-hidden /></span>
                <div><p className="text-xs font-semibold uppercase tracking-wide text-muted">{it.label}</p>{it.href ? <a href={it.href} className="font-semibold hover:text-primary" target={it.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">{it.value}</a> : <p className="font-semibold">{it.value}</p>}</div>
              </div>
            ))}
          </Card>
          {c?.serviceAreas && <Card className="p-5 text-sm"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Service areas</p><p className="mt-1">{c.serviceAreas}</p></Card>}
          {c?.mapEmbedUrl && /^https:\/\/(www\.)?google\.com\/maps\/embed/.test(c.mapEmbedUrl) && (
            <Card className="overflow-hidden"><iframe title="Office location map" src={c.mapEmbedUrl} className="aspect-[4/3] w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></Card>
          )}
        </div>
        <Card className="p-5 sm:p-8">
          <h2 className="text-xl font-bold">Send a message</h2>
          {ref && <div role="status" className="mt-4 flex gap-3 rounded-xl bg-soft/70 p-4 text-sm"><CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden /><p>Message sent. Your reference is <strong className="text-primary">{ref}</strong>. We will get back to you soon.</p></div>}
          <form noValidate onSubmit={handleSubmit((v) => send.mutate(v))} className="mt-5 grid gap-5 sm:grid-cols-2">
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><input tabIndex={-1} autoComplete="off" {...register('website')} /></div>
            <Field label="Name" htmlFor="c-name" required error={errors.name?.message}><Input id="c-name" autoComplete="name" aria-invalid={!!errors.name} {...register('name')} /></Field>
            <Field label="Phone" htmlFor="c-phone" required error={errors.phone?.message}><Input id="c-phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register('phone')} /></Field>
            <Field label="Email" htmlFor="c-email" error={errors.email?.message} className="sm:col-span-2"><Input id="c-email" type="email" autoComplete="email" {...register('email')} /></Field>
            <Field label="Subject" htmlFor="c-subject" required error={errors.subject?.message} className="sm:col-span-2"><Input id="c-subject" aria-invalid={!!errors.subject} {...register('subject')} /></Field>
            <Field label="Message" htmlFor="c-msg" required error={errors.description?.message} className="sm:col-span-2"><Textarea id="c-msg" rows={5} aria-invalid={!!errors.description} {...register('description')} /></Field>
            <div className="sm:col-span-2">
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-[#174C3C]" {...register('consent')} /><span>I agree to be contacted about this message.</span></label>
              {errors.consent && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{errors.consent.message}</p>}
            </div>
            <div className="sm:col-span-2"><Button type="submit" size="lg" disabled={send.isPending}>{send.isPending ? <><Loader2 className="animate-spin" /> Sending…</> : 'Send Message'}</Button></div>
          </form>
        </Card>
      </section>
    </>
  );
}
