import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, CheckCircle2, Copy, FileText, Loader2, Paperclip, X } from 'lucide-react';
import { usePageTitle } from '@site/components/layout/Layout';
import { Button } from '@site/components/ui/button';
import { Card, Eyebrow, Field, Input, Select, Textarea } from '@site/components/ui/primitives';
import { useServices } from '@site/hooks/usePublic';
import { api } from '@site/lib/api';
import { buildFormData, emailSchema, phoneSchema, MAX_FILE_MB, ACCEPTED_FILES } from '@site/lib/enquiry';
import { cn } from '@site/lib/utils';

const BUDGETS = ['Below ₹20 lakh', '₹20–40 lakh', '₹40–60 lakh', '₹60 lakh – ₹1 crore', 'Above ₹1 crore', 'Not decided yet'];
const PROJECT_TYPES = ['New house', 'Additional floor / extension', 'Renovation', 'Commercial building', 'Material supply only', 'Other'];

const schema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(160),
  phone: phoneSchema,
  email: emailSchema,
  location: z.string().trim().min(2, 'Please enter the plot or project location').max(300),
  plotSize: z.string().trim().max(120).optional(),
  projectType: z.string().optional(),
  budgetRange: z.string().optional(),
  services: z.array(z.string()).min(1, 'Select at least one service'),
  description: z.string().trim().max(5000).optional(),
  preferredContact: z.enum(['phone', 'whatsapp', 'email']),
  consent: z.literal(true, { message: 'Please agree to be contacted about your enquiry' }),
  website: z.string().max(0).optional(),
});

export default function Quote() {
  usePageTitle('Request a Quote');
  const [params] = useSearchParams();
  const { data: services } = useServices();
  const startedAt = useRef(Date.now());
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');
  const [result, setResult] = useState(null);
  const refItem = params.get('ref') || '';
  const source = ['design_enquiry', 'material_enquiry', 'service_enquiry'].includes(params.get('source')) ? params.get('source') : 'quote_form';

  const defaults = useMemo(() => ({
    name: '', phone: '', email: '', location: '', plotSize: '', projectType: '', budgetRange: '',
    services: params.get('service') ? [params.get('service')] : [], description: refItem ? `Interested in: ${refItem}\n` : '',
    preferredContact: 'phone', consent: false, website: '',
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const { register, handleSubmit, control, reset, setError, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: defaults, mode: 'onTouched' });

  const submit = useMutation({
    mutationFn: (values) => api('/public/enquiries', { method: 'POST', body: buildFormData({ ...values, source, referenceItem: refItem, sourcePage: window.location.pathname + window.location.search, formStartedAt: startedAt.current }, files) }),
    onSuccess: (data) => { setResult(data); reset(defaults); setFiles([]); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    onError: (err) => {
      err.details?.forEach((d) => d.path && setError(d.path, { message: d.message }));
      toast.error(err.status === 429 ? 'Too many submissions. Please wait a few minutes and try again.' : err.message);
    },
  });

  const onFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    const next = [...files, ...picked].slice(0, 5);
    const big = next.find((f) => f.size > MAX_FILE_MB * 1024 * 1024);
    if (big) return setFileError(`${big.name} is larger than ${MAX_FILE_MB} MB`);
    setFileError(picked.length + files.length > 5 ? 'You can attach up to 5 files' : '');
    setFiles(next);
  };

  const serviceOptions = (services || []).map((s) => s.title);

  return (
    <section className="container-acw py-10 sm:py-14">
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card className="p-5 sm:p-8">
          <Eyebrow>Project enquiry</Eyebrow>
          <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">Request a construction & design quote</h1>
          <p className="mt-2 text-muted">Share your plot details and the services you need. Fields marked * are required.</p>

          <form noValidate onSubmit={handleSubmit((v) => submit.mutate(v))} className="mt-7 grid gap-5 sm:grid-cols-2">
            {/* Honeypot — hidden from people, bots tend to fill it */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label></div>

            <Field label="Full name" htmlFor="name" required error={errors.name?.message}>
              <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register('name')} />
            </Field>
            <Field label="Phone number" htmlFor="phone" required error={errors.phone?.message}>
              <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98XXX XXXXX" aria-invalid={!!errors.phone} {...register('phone')} />
            </Field>
            <Field label="Email address" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
            </Field>
            <Field label="Plot / project location" htmlFor="location" required error={errors.location?.message}>
              <Input id="location" placeholder="Area, city" aria-invalid={!!errors.location} {...register('location')} />
            </Field>
            <Field label="Plot dimensions" htmlFor="plotSize" hint="e.g. 30 × 50 ft">
              <Input id="plotSize" {...register('plotSize')} />
            </Field>
            <Field label="Project type" htmlFor="projectType">
              <Select id="projectType" {...register('projectType')}><option value="">Select</option>{PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
            </Field>
            <Field label="Estimated budget" htmlFor="budgetRange" className="sm:col-span-2">
              <Select id="budgetRange" {...register('budgetRange')}><option value="">Prefer not to say</option>{BUDGETS.map((t) => <option key={t}>{t}</option>)}</Select>
            </Field>

            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold">Required services <span className="text-danger" aria-hidden>*</span> <span className="font-normal text-muted">(select all that apply)</span></legend>
              <Controller control={control} name="services" render={({ field }) => (
                <div className="flex flex-wrap gap-2">
                  {serviceOptions.map((s) => {
                    const on = field.value.includes(s);
                    return (
                      <button key={s} type="button" aria-pressed={on} onClick={() => field.onChange(on ? field.value.filter((x) => x !== s) : [...field.value, s])}
                        className={cn('inline-flex items-center gap-1.5 rounded-[10px] border px-3.5 py-2 text-sm font-medium transition-colors', on ? 'border-primary bg-primary text-white' : 'border-line bg-white hover:border-primary/40')}>
                        {on && <Check className="size-4" aria-hidden />}{s}
                      </button>
                    );
                  })}
                </div>
              )} />
              {errors.services && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{errors.services.message}</p>}
            </fieldset>

            <Field label="Requirements & floor preferences" htmlFor="description" className="sm:col-span-2">
              <Textarea id="description" rows={4} placeholder="Number of floors, bedrooms, parking, special requirements…" {...register('description')} />
            </Field>

            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-semibold">Reference files <span className="font-normal text-muted">(optional — plot layout, sketches; up to 5 files, {MAX_FILE_MB} MB each)</span></p>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-dashed border-line bg-canvas px-4 py-4 text-sm font-medium text-muted hover:border-primary/40 focus-within:ring-2 focus-within:ring-primary/20">
                <Paperclip className="size-4" aria-hidden /> Choose files
                <input type="file" multiple accept={ACCEPTED_FILES} onChange={onFiles} className="sr-only" />
              </label>
              {fileError && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{fileError}</p>}
              {files.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm">
                      <FileText className="size-4 text-muted" aria-hidden /><span className="flex-1 truncate">{f.name}</span><span className="text-xs text-muted">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                      <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="rounded p-1 hover:bg-canvas"><X className="size-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold">Preferred contact method</legend>
              <div className="flex flex-wrap gap-4">
                {[['phone', 'Phone call'], ['whatsapp', 'WhatsApp'], ['email', 'Email']].map(([v, l]) => (
                  <label key={v} className="inline-flex items-center gap-2 text-sm"><input type="radio" value={v} className="size-4 accent-[#174C3C]" {...register('preferredContact')} />{l}</label>
                ))}
              </div>
            </fieldset>

            <div className="sm:col-span-2">
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-[#174C3C]" aria-invalid={!!errors.consent} {...register('consent')} />
                <span>I agree to be contacted by ACW — Ajay Construction Works about this enquiry. My details will not be shared with third parties.</span>
              </label>
              {errors.consent && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{errors.consent.message}</p>}
            </div>

            <div className="flex flex-col-reverse gap-4 border-t border-line pt-5 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted">Your enquiry goes directly to our project team.</p>
              <Button type="submit" size="lg" disabled={submit.isPending}>{submit.isPending ? <><Loader2 className="animate-spin" /> Submitting…</> : 'Submit Project Enquiry'}</Button>
            </div>
          </form>
        </Card>

        <aside className="space-y-5">
          {result && (
            <Card role="status" className="border-success/30 bg-soft/60 p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-primary"><CheckCircle2 className="size-5" aria-hidden />Enquiry received</h2>
              <p className="mt-2 text-sm">Thank you. Your reference number is</p>
              <div className="mt-2 flex items-center gap-2">
                <code className="rounded-lg bg-white px-3 py-1.5 font-display text-lg font-bold text-primary">{result.reference}</code>
                <button type="button" onClick={() => navigator.clipboard?.writeText(result.reference).then(() => toast.success('Reference copied'))} className="rounded-lg p-2 hover:bg-white" aria-label="Copy reference"><Copy className="size-4" /></button>
              </div>
              <p className="mt-3 text-sm text-muted">Please keep it for future communication. Our team will contact you using your preferred method.</p>
            </Card>
          )}
          <Card className="p-6">
            <h2 className="text-lg font-bold">What happens next?</h2>
            <ol className="mt-4 space-y-4 text-sm">
              {[['Discussion', 'We call to understand your plot, requirements and timeline.'], ['Site / plot review', 'Where needed, we review the plot orientation, road width and surroundings.'], ['Proposal', 'You receive an itemised estimate across design, materials, labour and supervision.']].map(([t, d], i) => (
                <li key={t} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-soft text-xs font-bold text-primary">{i + 1}</span><span><strong className="font-semibold">{t}.</strong> <span className="text-muted">{d}</span></span></li>
              ))}
            </ol>
          </Card>
          <Card className="p-6 text-sm">
            <p className="text-muted">Have a general question instead?</p>
            <Link to="/contact" className="mt-1 inline-block font-semibold text-primary hover:underline">Contact us →</Link>
          </Card>
        </aside>
      </div>
    </section>
  );
}
