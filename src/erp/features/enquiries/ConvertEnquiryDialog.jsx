import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { Checkbox, Field, Input } from '@erp/components/ui/primitives';
import { EnumSelect, UserSelect } from '@erp/components/shared/pickers';
import { useApiMutation } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api } from '@erp/lib/api';
import { cn } from '@erp/lib/utils';
import { PROJECT_TYPES } from './constants';

const guessType = (e) => {
  const s = `${e.projectType || ''} ${e.service || ''}`.toLowerCase();
  if (s.includes('renovat')) return 'renovation';
  if (s.includes('commercial')) return 'commercial';
  if (s.includes('design')) return 'design_only';
  if (s.includes('duplex')) return 'duplex';
  if (s.includes('villa')) return 'villa';
  return 'residential_house';
};

export function ConvertEnquiryDialog({ enquiry: e, open, onOpenChange, onDone }) {
  const { can } = useAuth();
  const [mode, setMode] = useState(e.duplicates?.length ? 'existing' : 'new');
  const [existingId, setExistingId] = useState(e.duplicates?.[0]?._id || '');
  const [customer, setCustomer] = useState({ name: e.name, phone: e.phone, email: e.email || '' });
  const [createProject, setCreateProject] = useState(can('projects:create'));
  const [project, setProject] = useState({ name: `${e.name} — ${e.service || 'Residence'}`, projectType: guessType(e), siteAddress: e.location || '', city: '', manager: '' });
  const [dups, setDups] = useState(null);
  const [matches, setMatches] = useState(e.duplicates || []);

  const m = useApiMutation((body) => api(`/enquiries/${e._id}/convert`, { method: 'POST', body }), {
    invalidate: ['enquiries', ['enquiry', e._id], 'customers', 'projects', 'dashboard', 'enquiry-count'],
    success: (r) => `Customer ${r.customer.code} created${r.project ? ` with project ${r.project.code}` : ''}`,
    onSuccess: (r) => { onOpenChange(false); onDone?.(r); },
    onError: (err) => { if (err.code === 'POSSIBLE_DUPLICATE') { setDups(err.details?.duplicates || []); return true; } return false; },
  });

  const submit = (confirmDuplicate = false) => {
    const body = { createProject };
    if (mode === 'existing') body.existingCustomerId = existingId;
    else { body.customer = { name: customer.name, phone: customer.phone, ...(customer.email ? { email: customer.email } : {}) }; if (confirmDuplicate) body.confirmDuplicate = true; }
    if (createProject) body.project = { ...project, manager: project.manager || undefined, city: project.city || undefined, siteAddress: project.siteAddress || undefined };
    m.mutate(body);
  };
  const setP = (k) => (ev) => setProject((p) => ({ ...p, [k]: ev.target.value }));
  const setC = (k) => (ev) => setCustomer((p) => ({ ...p, [k]: ev.target.value }));
  const radio = (val, label, desc) => (
    <label className={cn('flex cursor-pointer gap-3 rounded-xl border p-3.5', mode === val ? 'border-primary bg-soft/40' : 'border-line')}>
      <input type="radio" name="mode" className="mt-1 accent-[#174C3C]" checked={mode === val} onChange={() => setMode(val)} />
      <span><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-muted">{desc}</span></span>
    </label>
  );

  return (
    <Modal open={open} onOpenChange={onOpenChange} size="lg" title={`Convert ${e.reference}`} description="Creates the customer record (and optionally a project) in one step. Duplicates are checked by phone and email."
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button loading={m.isPending} disabled={mode === 'existing' && !existingId} onClick={() => submit(false)}>Convert</Button></>}>
      <div className="space-y-5">
        {matches.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {radio('existing', 'Link to existing customer', 'Recommended — a matching customer exists')}
            {radio('new', 'Create a new customer', 'Only if this is genuinely a different person')}
          </div>
        )}
        {mode === 'existing' ? (
          <Field label="Existing customer" htmlFor="cv-existing">
            <select id="cv-existing" className="h-10 w-full rounded-[10px] border border-line bg-white px-3 text-sm" value={existingId} onChange={(ev) => setExistingId(ev.target.value)}>
              {matches.map((d) => <option key={d._id} value={d._id}>{d.name} · {d.code} · {d.phone}</option>)}
            </select>
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Customer name" htmlFor="cv-name" required><Input id="cv-name" value={customer.name} onChange={setC('name')} /></Field>
            <Field label="Phone" htmlFor="cv-phone" required><Input id="cv-phone" value={customer.phone} onChange={setC('phone')} /></Field>
            <Field label="Email" htmlFor="cv-email"><Input id="cv-email" type="email" value={customer.email} onChange={setC('email')} /></Field>
          </div>
        )}

        {dups && (
          <div role="alert" className="rounded-xl border border-warning/30 bg-amber-50 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-warning" />A customer with the same phone or email already exists</p>
            <ul className="mt-2 list-disc pl-6 text-charcoal/80">{dups.map((d) => <li key={d._id}>{d.name} · {d.code} · {d.phone}</li>)}</ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => { setMatches(dups); setMode('existing'); setExistingId(dups[0]?._id); setDups(null); }}>Link to {dups[0]?.name}</Button>
              <Button size="sm" variant="danger" onClick={() => submit(true)} loading={m.isPending}>Create anyway</Button>
            </div>
          </div>
        )}

        {can('projects:create') && (
          <div className="rounded-xl border border-line p-4">
            <Checkbox label="Also create a project" checked={createProject} onChange={(ev) => setCreateProject(ev.target.checked)} />
            {createProject && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Project name" htmlFor="cv-pname" className="sm:col-span-2"><Input id="cv-pname" value={project.name} onChange={setP('name')} /></Field>
                <Field label="Project type" htmlFor="cv-ptype"><EnumSelect id="cv-ptype" options={PROJECT_TYPES} value={project.projectType} onChange={setP('projectType')} /></Field>
                <Field label="Project manager" htmlFor="cv-pm"><UserSelect id="cv-pm" placeholder="Assign later" value={project.manager} onChange={setP('manager')} /></Field>
                <Field label="Site address" htmlFor="cv-addr"><Input id="cv-addr" value={project.siteAddress} onChange={setP('siteAddress')} /></Field>
                <Field label="City" htmlFor="cv-city"><Input id="cv-city" value={project.city} onChange={setP('city')} /></Field>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
