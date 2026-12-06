import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Upload, X } from 'lucide-react';
import { Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { Checkbox, Field, Input, Select, Textarea } from '@erp/components/ui/primitives';
import { EnumSelect, UserSelect } from '@erp/components/shared/pickers';
import { useApiMutation } from '@erp/hooks/useApi';
import { api, toFormData } from '@erp/lib/api';
import { CATEGORY_LABELS, DESIGN_ACCEPT, DESIGN_CATEGORIES, DESIGN_FLOORS, FLOOR_LABELS } from './constants';

const MAX_MB = 25;

function FilePicker({ files, setFiles, error }) {
  const [drag, setDrag] = useState(false);
  const add = (list) => setFiles((f) => [...f, ...Array.from(list || [])].slice(0, 10));
  return (
    <div>
      <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-7 text-center text-sm ${drag ? 'border-primary bg-soft/40' : 'border-line hover:bg-canvas'}`}>
        <Upload className="size-6 text-primary" />
        <span className="font-semibold">Drop drawings here or click to browse</span>
        <span className="text-xs text-muted">PDF, JPG, PNG, WebP, DWG, DXF · up to 10 files</span>
        <input type="file" multiple accept={DESIGN_ACCEPT} className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      </label>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg bg-canvas px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className={`text-xs ${f.size > MAX_MB * 1048576 ? 'font-semibold text-danger' : 'text-muted'}`}>{(f.size / 1048576).toFixed(1)} MB</span>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="text-muted hover:text-danger"><X className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

const fileError = (files) => (!files.length ? 'Add at least one drawing file' : files.some((f) => f.size > MAX_MB * 1048576) ? `Each file must be under ${MAX_MB} MB` : null);

export function UploadDesignDialog({ open, onOpenChange, projectId, floor, onCreated }) {
  const projects = useQuery({ queryKey: ['options', 'projects'], queryFn: () => api('/projects/options?active=true'), staleTime: 60_000 });
  const [v, setV] = useState({ project: projectId || '', title: '', category: 'floor_plan', floor: floor || 'ground', designer: '', scale: '', sheetNumber: '', description: '' });
  const [files, setFiles] = useState([]);
  const [touched, setTouched] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useApiMutation(() => api('/designs', { method: 'POST', body: toFormData({ ...v, designer: v.designer || undefined }, { files }) }), {
    invalidate: ['designs', 'design-workspace', 'project', 'dashboard'], success: (d) => `Drawing ${d.code} uploaded as ${d.currentVersion}`, onSuccess: (d) => { onOpenChange(false); onCreated?.(d); },
  });
  const fErr = fileError(files);
  const valid = v.project && v.title.trim().length >= 2 && !fErr;
  return (
    <Modal open={open} onOpenChange={onOpenChange} size="lg" title="Upload drawing" description="Starts at version v1.0 as a draft. Submit it for review when ready."
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button loading={m.isPending} onClick={() => { setTouched(true); if (valid) m.mutate(); }}>Upload</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project" htmlFor="ud-proj" required className="sm:col-span-2" error={touched && !v.project ? 'Select a project' : undefined}>
          <Select id="ud-proj" value={v.project} onChange={set('project')} disabled={Boolean(projectId)}>
            <option value="">{projects.isPending ? 'Loading…' : 'Select project'}</option>
            {(projects.data || []).map((p) => <option key={p._id} value={p._id}>{p.name} · {p.code}</option>)}
          </Select>
        </Field>
        <Field label="Drawing title" htmlFor="ud-title" required className="sm:col-span-2" error={touched && v.title.trim().length < 2 ? 'Enter a title' : undefined}><Input id="ud-title" value={v.title} onChange={set('title')} placeholder="e.g. Ground floor plan — furniture layout" /></Field>
        <Field label="Category" htmlFor="ud-cat"><EnumSelect id="ud-cat" options={DESIGN_CATEGORIES} labels={CATEGORY_LABELS} value={v.category} onChange={set('category')} /></Field>
        <Field label="Floor" htmlFor="ud-floor"><EnumSelect id="ud-floor" options={DESIGN_FLOORS} labels={FLOOR_LABELS} value={v.floor} onChange={set('floor')} /></Field>
        <Field label="Designer" htmlFor="ud-des"><UserSelect id="ud-des" placeholder="Me / unassigned" value={v.designer} onChange={set('designer')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Scale" htmlFor="ud-scale"><Input id="ud-scale" value={v.scale} onChange={set('scale')} placeholder="1:100" /></Field>
          <Field label="Sheet no." htmlFor="ud-sheet"><Input id="ud-sheet" value={v.sheetNumber} onChange={set('sheetNumber')} placeholder="A-101" /></Field>
        </div>
        <Field label="Description" htmlFor="ud-desc" className="sm:col-span-2"><Textarea id="ud-desc" rows={2} value={v.description} onChange={set('description')} /></Field>
        <div className="sm:col-span-2"><FilePicker files={files} setFiles={setFiles} error={touched ? fErr : null} /></div>
      </div>
    </Modal>
  );
}

export function NewVersionDialog({ design, onOpenChange }) {
  const [files, setFiles] = useState([]);
  const [notes, setNotes] = useState('');
  const [major, setMajor] = useState(false);
  const [touched, setTouched] = useState(false);
  const openRevisions = (design.revisionRequests || []).filter((r) => !r.resolvedInVersion);
  const m = useApiMutation(() => api(`/designs/${design._id}/versions`, { method: 'POST', body: toFormData({ notes, major }, { files }) }), {
    invalidate: [['design', design._id], 'designs', 'design-workspace'], success: (d) => `Uploaded ${d.currentVersion}`, onSuccess: () => onOpenChange(false),
  });
  const fErr = fileError(files);
  return (
    <Modal open onOpenChange={onOpenChange} size="lg" title={`New version · ${design.title}`} description={`Current: ${design.currentVersion}. Older versions are kept read-only.`}
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button loading={m.isPending} onClick={() => { setTouched(true); if (!fErr) m.mutate(); }}>Upload version</Button></>}>
      <div className="space-y-4">
        {openRevisions.length > 0 && (
          <div className="rounded-xl border border-warning/30 bg-amber-50 p-3 text-sm">
            <p className="font-semibold">Open revision requests</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-charcoal/80">{openRevisions.map((r) => <li key={r._id}>{r.note}</li>)}</ul>
            <p className="mt-1.5 text-xs text-muted">These are marked resolved in the new version.</p>
          </div>
        )}
        <FilePicker files={files} setFiles={setFiles} error={touched ? fErr : null} />
        <Field label="What changed?" htmlFor="nv-notes"><Textarea id="nv-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} placeholder="e.g. Moved staircase 600 mm north, enlarged kitchen window" /></Field>
        <Checkbox label="Major revision (bumps v1.x → v2.0)" checked={major} onChange={(e) => setMajor(e.target.checked)} />
      </div>
    </Modal>
  );
}
