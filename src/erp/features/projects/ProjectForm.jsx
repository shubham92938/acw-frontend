import { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { api } from '@erp/lib/api';
import { applyServerErrors, useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { useCrumb } from '@erp/components/layout/Breadcrumbs';
import { Field, Input, Select, Textarea, Skeleton, Card } from '@erp/components/ui/primitives';
import { FormSection, PageHeader } from '@erp/components/ui/page';
import { Button } from '@erp/components/ui/button';
import { ErrorState } from '@erp/components/ui/states';
import { EnumSelect, UserSelect, useUserOptions } from '@erp/components/shared/pickers';
import { isoDay, money, toRupeeInput } from '@erp/lib/format';
import { PROJECT_TYPES, TYPE_LABELS } from './constants';

const rupee = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount in rupees').or(z.literal(''));
const schema = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(200),
  customer: z.string().min(1, 'Select a customer'),
  projectType: z.string(), configuration: z.string().max(200), siteAddress: z.string().max(400), city: z.string().max(120),
  plotArea: z.string().max(80), plotDimensions: z.string().max(80), builtUpArea: z.string().max(80),
  floors: z.string().regex(/^\d{0,2}$/, 'Enter a number'),
  startDate: z.string(), expectedCompletionDate: z.string(),
  budget: rupee, budgetBreakdown: z.object({ design: rupee, material: rupee, labour: rupee, supervision: rupee, other: rupee }),
  manager: z.string(), team: z.array(z.string()), description: z.string().max(5000), notes: z.string().max(5000),
}).refine((v) => !v.startDate || !v.expectedCompletionDate || v.expectedCompletionDate >= v.startDate, { path: ['expectedCompletionDate'], message: 'Must be after the start date' });

const toForm = (p = {}, customer = '') => ({
  name: p.name || '', customer: p.customer?._id || p.customer || customer, projectType: p.projectType || 'residential_house', configuration: p.configuration || '',
  siteAddress: p.siteAddress || '', city: p.city || '', plotArea: p.plotArea || '', plotDimensions: p.plotDimensions || '', builtUpArea: p.builtUpArea || '',
  floors: p.floors === undefined || p.floors === null ? '' : String(p.floors), startDate: p.startDate ? isoDay(p.startDate) : '', expectedCompletionDate: p.expectedCompletionDate ? isoDay(p.expectedCompletionDate) : '',
  budget: toRupeeInput(p.budget) === '0' ? '' : toRupeeInput(p.budget),
  budgetBreakdown: Object.fromEntries(['design', 'material', 'labour', 'supervision', 'other'].map((k) => [k, p.budgetBreakdown?.[k] ? toRupeeInput(p.budgetBreakdown[k]) : ''])),
  manager: p.manager?._id || p.manager || '', team: (p.team || []).map((t) => t._id || t), description: p.description || '', notes: p.notes || '',
});

export default function ProjectForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const q = useGet(['project', id], editing ? `/projects/${id}` : null);
  useCrumb(editing ? (q.data ? `Edit ${q.data.code}` : 'Edit') : 'New project');
  if (editing && q.isPending) return <Skeleton className="h-96" />;
  if (editing && q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  return <ProjectFormInner project={q.data} />;
}

function ProjectFormInner({ project }) {
  const editing = Boolean(project);
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const { can } = useAuth();
  const finance = can('invoices:view', 'reports:financial', 'estimates:view', 'expenses:approve');
  const customers = useQuery({ queryKey: ['options', 'customers'], queryFn: () => api('/customers/options'), staleTime: 60_000 });
  const users = useUserOptions();
  const { register, handleSubmit, control, setError, watch, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: toForm(project, sp.get('customer') || '') });
  useEffect(() => { document.title = `${editing ? 'Edit project' : 'New project'} · ACW ERP`; }, [editing]);
  const bd = watch('budgetBreakdown');
  const bdSum = Object.values(bd || {}).reduce((s, v) => s + (Number(v) || 0), 0);

  const m = useApiMutation((body) => (editing ? api(`/projects/${project._id}`, { method: 'PATCH', body }) : api('/projects', { method: 'POST', body })), {
    invalidate: ['projects', ['project', project?._id], 'dashboard', 'customer'],
    success: (p) => (editing ? 'Project updated' : `Project ${p.code} created with default stages`),
    onSuccess: (p) => navigate(`/projects/${p._id}`, { replace: true }),
    onError: (e) => applyServerErrors(e, setError),
  });
  const submit = (v) => {
    const body = { ...v, manager: v.manager || undefined, floors: v.floors === '' ? undefined : Number(v.floors) };
    if (!finance) { delete body.budget; delete body.budgetBreakdown; }
    if (editing) delete body.customer;
    m.mutate(body);
  };

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="mx-auto max-w-4xl">
      <Link to={editing ? `/projects/${project._id}` : '/projects'} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />{editing ? project.name : 'Projects'}</Link>
      <PageHeader title={editing ? `Edit ${project.code}` : 'New project'} description={editing ? 'Changes are recorded in the project activity log.' : 'The 16 default construction stages are created automatically; you can customise them afterwards.'} />
      <div className="space-y-5">
        <FormSection step={1} title="Project & customer" description="Who the project is for and what is being built.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project name" htmlFor="p-name" required error={errors.name?.message} className="sm:col-span-2"><Input id="p-name" placeholder="e.g. Sharma Residence — G+1" {...register('name')} /></Field>
            <Field label="Customer" htmlFor="p-cust" required error={errors.customer?.message} hint={editing ? 'The customer cannot be changed after creation.' : undefined}>
              <Select id="p-cust" disabled={editing} {...register('customer')}>
                <option value="">{customers.isPending ? 'Loading…' : 'Select customer'}</option>
                {editing && project.customer && <option value={project.customer._id}>{project.customer.name} · {project.customer.code}</option>}
                {(customers.data || []).filter((c) => !editing || c._id !== project.customer?._id).map((c) => <option key={c._id} value={c._id}>{c.name} · {c.code} · {c.phone}</option>)}
              </Select>
            </Field>
            <Field label="Project type" htmlFor="p-type"><EnumSelect id="p-type" options={PROJECT_TYPES} labels={TYPE_LABELS} {...register('projectType')} /></Field>
            <Field label="Configuration" htmlFor="p-conf" hint="e.g. G+2 · 4 BHK"><Input id="p-conf" {...register('configuration')} /></Field>
            <Field label="Floors" htmlFor="p-floors" error={errors.floors?.message}><Input id="p-floors" inputMode="numeric" {...register('floors')} /></Field>
            <Field label="Description" htmlFor="p-desc" className="sm:col-span-2"><Textarea id="p-desc" rows={3} {...register('description')} /></Field>
          </div>
        </FormSection>

        <FormSection step={2} title="Site" description="Location and plot details.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Site address" htmlFor="p-addr" className="sm:col-span-2"><Input id="p-addr" {...register('siteAddress')} /></Field>
            <Field label="City" htmlFor="p-city"><Input id="p-city" {...register('city')} /></Field>
            <Field label="Plot area" htmlFor="p-plot" hint="e.g. 1,200 sq ft"><Input id="p-plot" {...register('plotArea')} /></Field>
            <Field label="Plot dimensions" htmlFor="p-dim" hint="e.g. 30 × 40 ft"><Input id="p-dim" {...register('plotDimensions')} /></Field>
            <Field label="Built-up area" htmlFor="p-bua"><Input id="p-bua" {...register('builtUpArea')} /></Field>
          </div>
        </FormSection>

        <FormSection step={3} title="Schedule & team" description="Target dates and who is responsible.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date" htmlFor="p-start"><Input id="p-start" type="date" {...register('startDate')} /></Field>
            <Field label="Expected completion" htmlFor="p-end" error={errors.expectedCompletionDate?.message}><Input id="p-end" type="date" {...register('expectedCompletionDate')} /></Field>
            <Field label="Project manager" htmlFor="p-mgr"><UserSelect id="p-mgr" placeholder="Assign later" {...register('manager')} /></Field>
            <Field label="Site team" htmlFor="p-team" hint="Assigned members can see this project (supervisors only see assigned projects).">
              <Controller control={control} name="team" render={({ field }) => (
                <div id="p-team" className="max-h-44 space-y-1 overflow-y-auto rounded-[10px] border border-line p-2 scrollbar-thin">
                  {(users.data || []).filter((u) => u.role?.key !== 'owner').map((u) => (
                    <label key={u._id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-canvas">
                      <input type="checkbox" className="size-4 accent-[#174C3C]" checked={field.value.includes(u._id)} onChange={(e) => field.onChange(e.target.checked ? [...field.value, u._id] : field.value.filter((x) => x !== u._id))} />
                      <span className="flex-1">{u.name}</span><span className="text-xs text-muted">{u.role?.name}</span>
                    </label>
                  ))}
                  {users.data?.length === 0 && <p className="p-2 text-xs text-muted">No team members yet.</p>}
                </div>
              )} />
            </Field>
          </div>
        </FormSection>

        {finance && (
          <FormSection step={4} title="Budget" description="Internal budget in rupees. Never shown publicly or to site supervisors.">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Total budget (₹)" htmlFor="p-budget" error={errors.budget?.message}><Input id="p-budget" inputMode="decimal" {...register('budget')} /></Field>
              {['design', 'material', 'labour', 'supervision', 'other'].map((k) => (
                <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} (₹)`} htmlFor={`p-bd-${k}`} error={errors.budgetBreakdown?.[k]?.message}><Input id={`p-bd-${k}`} inputMode="decimal" {...register(`budgetBreakdown.${k}`)} /></Field>
              ))}
            </div>
            {bdSum > 0 && <p className="mt-3 text-xs text-muted">Breakdown total: <strong className="tabular">{money(Math.round(bdSum * 100))}</strong></p>}
          </FormSection>
        )}

        <FormSection step={finance ? 5 : 4} title="Internal notes">
          <Textarea aria-label="Internal notes" rows={3} {...register('notes')} />
        </FormSection>
      </div>
      <div className="sticky bottom-16 z-10 mt-6 flex justify-end gap-2 rounded-2xl border border-line bg-white/95 p-3 shadow-[var(--shadow-card)] backdrop-blur lg:bottom-4">
        <Button variant="outline" type="button" onClick={() => navigate(-1)}>Cancel</Button>
        <Button type="submit" loading={m.isPending}>{editing ? 'Save changes' : 'Create project'}</Button>
      </div>
    </form>
  );
}
