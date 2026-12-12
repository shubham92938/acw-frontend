import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Download, FileText, Maximize, Plus, RotateCcw, Search, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { TransformComponent, TransformWrapper, useControls } from 'react-zoom-pan-pinch';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getViews, workspaceViews } from './config';
import { previewCsv } from './export';
import { createSampleRecords } from './sampleData';
import { createExtendedSampleRecords } from './extendedSampleData';
import { fileProblem } from './projectFileValidation';
import './workspace.css';
import SiteReports from './SiteReports';
import EstimateBuilder from './EstimateBuilder';
import { DrawingCards, DrawingFilters, sampleDrawingImage } from './DrawingLibrary';
import MaterialInsights from './MaterialInsights';
import MaterialImage, { MaterialName } from './MaterialImage';
import SiteVisitCalendar from './SiteVisitCalendar';
import { displayQuantity, normalizeQuantity, remainingQuantity, sumSupply } from './quantityMath';

const WorkspaceContext = createContext(null);
export function WorkspaceProvider({ children }) {
  const [records, setRecords] = useState(createSampleRecords);
  const upsert = (key, record) => setRecords(old => ({ ...old, [key]: record.id ? (old[key] || []).map(item => item.id === record.id ? record : item) : [...(old[key] || []), { ...record, id: crypto.randomUUID() }] }));
  const saveAttendanceBatch = (entries) => setRecords(old => { const current = old.attendance || []; const keys = new Set(entries.map(entry => `${entry.projectId}|${entry.date}|${entry.workerId}`)); const remaining = current.filter(entry => !keys.has(`${entry.projectId}|${entry.date}|${entry.workerId}`)); return { ...old, attendance: [...remaining, ...entries.map(entry => ({ ...entry, id: current.find(oldEntry => oldEntry.projectId === entry.projectId && oldEntry.date === entry.date && oldEntry.workerId === entry.workerId)?.id || crypto.randomUUID() }))] }; });
  const clearPreview = () => setRecords({});
  const restoreSamples = () => setRecords(createSampleRecords());
  const loadExtendedSamples = () => setRecords(createExtendedSampleRecords());
  const remove = (key, id) => setRecords(old => ({ ...old, [key]: (old[key] || []).filter(item => item.id !== id) }));
  return <WorkspaceContext.Provider value={{ records, upsert, remove, saveAttendanceBatch, clearPreview, restoreSamples, loadExtendedSamples }}>{children}</WorkspaceContext.Provider>;
}
export const useWorkspace = () => useContext(WorkspaceContext);
const allViews = Object.values(workspaceViews).flat();
const getLabel = (key, id, records) => { const item = (records[key] || []).find(record => record.id === id); return item ? `${item.name || 'Untitled'}${key === 'designs' && item.version ? ` · v${item.version}` : ''}` : 'Unavailable'; };
const fieldLabel = (view, key) => ({ supplied: 'Net supplied', remaining: 'Remaining', unit: 'Unit' }[key] || view.fields.find(field => field.name === key)?.label || key);
const amount = value => Number(value || 0);
export function netSupplied(records, projectId, materialId, excludeId) {
  return sumSupply((records.materialSupplies || []).filter(item => item.projectId === projectId && item.materialId === materialId && item.id !== excludeId));
}
function displayValue(view, item, key, records) {
  if (key === 'unit' && view.id === 'materialPlans') return (records.materials || []).find(material => material.id === item.materialId)?.unit || '—';
  if (key === 'supplied') return displayQuantity(netSupplied(records, item.projectId, item.materialId));
  if (key === 'remaining') return displayQuantity(remainingQuantity(item.quantity, netSupplied(records, item.projectId, item.materialId)));
  const field = view.fields.find(x => x.name === key);
  if (field?.type === 'relation') return getLabel(field.source, item[key], records);
  if (item[key] === undefined || item[key] === '') return '—';
  if (key === 'progress') return `${item[key]}%`;
  if (['rate','amount'].includes(key)) return `₹${amount(item[key]).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  return String(item[key]);
}
function referenceWarning(view, item, records) {
  if (view.id === 'designs' && (records.designs || []).some(record => record.id !== item.id && record.familyId === item.id)) return 'Remove related preview revisions before removing their original drawing.';
  for (const other of allViews) {
    const relationFields = other.fields.filter(field => field.type === 'relation' && field.source === view.id);
    if ((records[other.id] || []).some(record => relationFields.some(field => record[field.name] === item.id))) return `This ${view.singular} is used by ${other.title.toLowerCase()}. Remove those preview records first.`;
  }
  if (view.id === 'materialPlans' && (records.materialSupplies || []).some(r => r.projectId === item.projectId && r.materialId === item.materialId)) return 'Remove the related supply records before removing this plan.';
  return '';
}
function validateRecord(view, values, records) {
  for (const field of view.fields.filter(field=>field.type==='relation' && values[field.name])) { if (!(records[field.source] || []).some(item=>item.id===values[field.name])) return `${field.label} is no longer available. Select an existing preview record.`; }
  if (view.id === 'materials' && values.attachment && !['image/jpeg','image/png'].includes(values.attachment.type)) return 'A material image must be JPG or PNG.';
  if (values.attachment) { const problem = fileProblem(values.attachment, view.id === 'documents' ? values.category : view.id === 'materials' ? 'House image' : 'Other'); if (problem) return problem; }
  const emptyRequired = view.fields.find(field => field.required && ['text','textarea'].includes(field.type) && !String(values[field.name] || '').trim());
  if (emptyRequired) return `${emptyRequired.label} cannot be blank.`;
  if (view.id === 'projects' && values.id) { const prior=(records.projects || []).find(item=>item.id===values.id); if(prior && prior.customerId!==values.customerId && referenceWarning(view,prior,records)) return 'Remove linked project records before changing its customer.'; }
  if (view.id === 'stages' && values.plannedStart && values.plannedDate && values.plannedStart > values.plannedDate) return 'The planned end must be on or after the planned start.';
  if (values.startDate && values.completionDate && values.startDate > values.completionDate) return 'The expected completion date must be on or after the start date.';
  if (view.id === 'designApprovals' && values.designId && (records.designs || []).find(drawing => drawing.id === values.designId)?.projectId !== values.projectId) return 'The selected drawing belongs to a different project.';
  if (view.id === 'designApprovals' && ['Revision Requested','Rejected'].includes(values.status) && !String(values.decision || '').trim()) return 'Add a reason for a rejection or revision request.';
  if (['estimates', 'invoices'].includes(view.id) && !(values.items || []).length) return 'Add at least one line item.';
  if (['estimates', 'invoices', 'payments'].includes(view.id) && values.customerId && values.projectId && (records.projects || []).find(p => p.id === values.projectId)?.customerId !== values.customerId) return 'The selected project belongs to a different customer.';
  if (values.date && values.dueDate && values.date > values.dueDate) return 'The due date must be on or after the issue date.';
  if (values.date && values.validUntil && values.date > values.validUntil) return 'The validity date must be on or after the issue date.';
  if (view.id === 'designs' && values.familyId && (records.designs || []).some(item => item.id !== values.id && (item.id === values.familyId || item.familyId === values.familyId) && String(item.version || '').trim().toLowerCase() === String(values.version || '').trim().toLowerCase())) return 'This drawing version already exists.';
  if (view.id === 'materialPlans') {
    if ((records.materialPlans || []).some(item => item.id !== values.id && item.projectId === values.projectId && item.materialId === values.materialId)) return 'A plan for this project and material already exists.';
    const prior = (records.materialPlans || []).find(item => item.id === values.id);
    if (prior && (prior.projectId !== values.projectId || prior.materialId !== values.materialId) && (records.materialSupplies || []).some(item => item.projectId === prior.projectId && item.materialId === prior.materialId)) return 'Project and material cannot be changed while supply records exist.';
  }
  if (view.id === 'materialSupplies') {
    if (!(records.materialPlans || []).some(item => item.projectId === values.projectId && item.materialId === values.materialId)) return 'Add a project plan for this material before recording supply.';
    const net = netSupplied(records, values.projectId, values.materialId, values.id);
    if (values.kind === 'Return' && amount(values.quantity) > net) return 'A return cannot exceed the net quantity supplied.';
    // Editing a delivery must not make existing returns exceed deliveries.
    const newNet = normalizeQuantity(net + (values.kind === 'Return' ? -1 : 1) * amount(values.quantity));
    if (newNet < 0) return 'This change would make net supplied quantity negative.';
    const prior = (records.materialSupplies || []).find(item => item.id === values.id);
    if (prior && (prior.projectId !== values.projectId || prior.materialId !== values.materialId) && netSupplied(records, prior.projectId, prior.materialId, values.id) < 0) return 'This change would leave returns greater than deliveries in the original plan.';
  }
  if (view.id === 'attendance' && (records.attendance || []).some(item => item.id !== values.id && item.projectId === values.projectId && item.workerId === values.workerId && item.date === values.date)) return 'Attendance for this worker, project and date already exists.';
  if (values.from && values.to && values.from > values.to) return 'The end date must be on or after the start date.';
  return '';
}
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus();
    const onKey = event => { if (event.key === 'Escape') closeRef.current(); if (event.key === 'Tab') { const nodes = [...(ref.current?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]') || [])]; if (!nodes.length) return; const first = nodes[0], last = nodes[nodes.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } } };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, []);
  return <div className="ws-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="ws-dialog" role="dialog" aria-modal="true" aria-labelledby="ws-dialog-title" tabIndex={-1} ref={ref}><div className="ws-dialog-head"><div><span className="eyebrow">TEMPORARY PREVIEW</span><h2 id="ws-dialog-title">{title}</h2></div><button type="button" className="ws-icon" onClick={onClose} aria-label="Close dialog"><X size={19}/></button></div>{children}</div></div>;
}
export function PreviewDataControls() {
  const { clearPreview, restoreSamples, loadExtendedSamples } = useWorkspace();
  const [action, setAction] = useState('');
  const [notice, setNotice] = useState('');
  const apply = () => { if (action === 'clear') clearPreview(); else if (action === 'extended') loadExtendedSamples(); else restoreSamples(); setNotice(action === 'clear' ? 'All preview records cleared for this session.' : action === 'extended' ? 'Large fictional demo loaded for this session.' : 'Fictional sample records restored.'); setAction(''); };
  return <div className="sample-controls"><div className="sample-control-buttons"><button type="button" onClick={() => {setNotice('');setAction('clear');}}>Clear preview</button><button type="button" onClick={() => {setNotice('');setAction('restore');}}>Restore samples</button><button type="button" onClick={() => {setNotice('');setAction('extended');}}>Load large demo</button></div>{notice && <span role="status">{notice}</span>}{action && <Dialog title={action === 'clear' ? 'Clear preview records?' : action === 'extended' ? 'Load large fictional demo?' : 'Restore sample records?'} onClose={() => setAction('')}><div className="ws-details"><p className="ws-form-note">This replaces all current in-memory records, including anything you entered during this session. Nothing is stored permanently. On refresh, the fictional samples return.</p><div className="ws-actions"><button type="button" className="ws-button ws-secondary" onClick={() => setAction('')}>Cancel</button><button type="button" className="ws-button ws-danger" onClick={apply}>{action === 'clear' ? 'Clear all preview records' : action === 'extended' ? 'Replace with large demo' : 'Replace with samples'}</button></div></div></Dialog>}</div>;
}
export function PreviewFile({ file }) {
  const [url, setUrl] = useState('');
  const viewer = useRef(null);
  const [fullscreenError, setFullscreenError] = useState(false);
  useEffect(() => { if (!file || typeof URL.createObjectURL !== 'function') return; const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next); }, [file]);
  if (!file) return null;
  const fullscreen = () => { if (!viewer.current?.requestFullscreen) { setFullscreenError(true); return; } viewer.current.requestFullscreen().catch(() => setFullscreenError(true)); };
  return <div className="ws-file-preview"><p><FileText size={16}/> {file.name}</p>
    {url && file.type.startsWith('image/') && <div ref={viewer} className="ws-viewer"><TransformWrapper initialScale={1} minScale={0.5} maxScale={5} centerOnInit><div className="ws-viewer-controls"><ZoomControls fullscreen={fullscreen}/></div><TransformComponent wrapperClass="ws-transform-wrap" contentClass="ws-transform-content"><img src={url} alt={`Preview of ${file.name}`}/></TransformComponent></TransformWrapper></div>}
    {url && file.type === 'application/pdf' && <iframe src={url} title={`Preview of ${file.name}`} sandbox=""/>}
    {fullscreenError && <small>Full-screen viewing is not available in this browser.</small>}
    {url && <a href={url} download={file.name}><Download size={15}/> Download selected file</a>}
  </div>;
}
function ZoomControls({ fullscreen }) {
  const { zoomIn, zoomOut, resetTransform } = useControls();
  return <><button type="button" aria-label="Zoom in" onClick={() => zoomIn()}><ZoomIn size={16}/></button><button type="button" aria-label="Zoom out" onClick={() => zoomOut()}><ZoomOut size={16}/></button><button type="button" aria-label="Reset zoom" onClick={() => resetTransform()}><RotateCcw size={16}/></button><button type="button" aria-label="Full screen" onClick={fullscreen}><Maximize size={16}/></button></>;
}
function LineItemsEditor({ items, onChange }) {
  const update = (index, name, value) => onChange(items.map((item, i) => i === index ? { ...item, [name]: value } : item));
  return <fieldset className="ws-items ws-wide"><legend>Line items *</legend><p>Item details are snapshots in this temporary preview. Totals, taxes and discounts are not calculated.</p>{items.map((item, index) => <div className="ws-item" key={item.key}><div className="ws-item-head"><strong>Item {index + 1}</strong><button type="button" className="ws-link" aria-label={`Remove item ${index + 1}`} onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove</button></div><div className="ws-item-fields"><label>Description *<input required aria-label={`Item ${index + 1} description`} value={item.description || ''} onChange={e => update(index,'description',e.target.value)} /></label><label>Quantity *<input required aria-label={`Item ${index + 1} quantity`} type="number" min="0.01" step="any" value={item.quantity || ''} onChange={e => update(index,'quantity',e.target.value)} /></label><label>Unit *<input required aria-label={`Item ${index + 1} unit`} value={item.unit || ''} onChange={e => update(index,'unit',e.target.value)} /></label><label>Rate (₹) *<input required aria-label={`Item ${index + 1} rate`} type="number" min="0" step="0.01" value={item.rate ?? ''} onChange={e => update(index,'rate',e.target.value)} /></label><label>Discount (%)<input aria-label={`Item ${index + 1} discount`} type="number" min="0" max="100" step="0.01" value={item.discount ?? ''} onChange={e => update(index,'discount',e.target.value)} /></label><label>Tax (%)<input aria-label={`Item ${index + 1} tax`} type="number" min="0" max="100" step="0.01" value={item.tax ?? ''} onChange={e => update(index,'tax',e.target.value)} /></label></div></div>)}<button type="button" className="ws-button ws-secondary" onClick={() => onChange([...items,{ key: crypto.randomUUID() }])}><Plus size={15}/> Add line item</button></fieldset>;
}
function LineItemsSummary({ items }) {
  return <section className="ws-item-summary"><h3>Line items</h3><p>No totals are calculated in this preview.</p><div className="ws-table-wrap"><table className="ws-table"><thead><tr><th>Description</th><th>Quantity</th><th>Unit</th><th>Rate (₹)</th><th>Discount (%)</th><th>Tax (%)</th></tr></thead><tbody>{items.map((item,index)=><tr key={item.key || index}><td>{item.description}</td><td>{item.quantity}</td><td>{item.unit}</td><td>{item.rate}</td><td>{item.discount || '—'}</td><td>{item.tax || '—'}</td></tr>)}</tbody></table></div></section>;
}
function RecordForm({ view, initial, records, onClose, onSave }) {
  const [values, setValues] = useState(initial || {});
  const [error, setError] = useState('');
  const drawingFamilyLocked = view.id === 'designs' && !!(initial?._revision || (initial?.id && (records.designs || []).some(item => item.id !== initial.id && (item.familyId || item.id) === (initial.familyId || initial.id))));
  const set = (name, value) => { setValues(old => ({ ...old, [name]: value })); setError(''); };
  function submit(event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const err = validateRecord(view, values, records);
    if (err) { setError(err); return; }
    const saved = view.id === 'materials' && initial?.sampleImage && values.name !== initial.name ? { ...values, sampleImage: undefined } : values;
    onSave(saved);
  }
  return <Dialog title={`${initial?.id ? 'Edit' : initial?._revision ? 'Create revision for' : 'Add'} ${view.singular}`} onClose={onClose}><form onSubmit={submit} className="ws-form"><p className="ws-form-note">For interface testing only. Your changes disappear on refresh, when the fictional samples return. Records are not private or official.</p><div className="ws-fields">{view.fields.map(field => {
    const id = `ws-${field.name}`;
    const common = { id, name: field.name, required: field.required || false, disabled: drawingFamilyLocked && ['projectId','name','floor','category'].includes(field.name), value: values[field.name] ?? '', onChange: e => set(field.name, e.target.value) };
    if (field.type === 'items') return <LineItemsEditor key={field.name} items={values.items || []} onChange={items => set(field.name, items)}/>;
    return <label className={field.type === 'textarea' || field.type === 'file' ? 'ws-wide' : ''} key={field.name} htmlFor={id}><span>{field.label}{field.required && ' *'}</span>{field.type === 'textarea' ? <textarea {...common} rows="3"/> : field.type === 'select' ? <select {...common}><option value="">Select {field.label.toLowerCase()}</option>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select> : field.type === 'relation' ? <><select {...common}><option value="">Select {field.label.toLowerCase()}</option>{(records[field.source] || []).map(item => <option key={item.id} value={item.id}>{getLabel(field.source, item.id, records)}</option>)}</select>{field.source === 'materials' && values[field.name] && <span className="material-selection-preview"><MaterialName material={(records.materials || []).find(item=>item.id===values[field.name])}/></span>}{!(records[field.source] || []).length && <small>Add a {field.label.toLowerCase()} in its workspace first.</small>}</> : field.type === 'file' ? <><input key={values[field.name]?.name || 'empty'} id={id} type="file" accept={field.accept} onChange={e => set(field.name, e.target.files?.[0] || null)}/>{values[field.name] && <><small>Selected: {values[field.name].name} · {view.id === 'materials' ? 'JPG or PNG' : 'JPG, PNG or PDF'}, up to 5 MB.</small><button type="button" className="ws-link" onClick={()=>set(field.name,null)}>Remove selected file</button></>}{view.id === 'designs' && values.sampleImage && <small>Fictional sample illustration shown when no file is selected.</small>}</> : <input {...common} type={field.type} min={field.min} max={field.max} step={field.step} />}</label>;
  })}</div>{error && <p className="ws-error" role="alert">{error}</p>}<div className="ws-actions"><button type="button" className="ws-button ws-secondary" onClick={onClose}>Cancel</button><button type="submit" className="ws-button ws-primary">{initial?.id ? 'Update preview' : 'Add to preview'}</button></div></form></Dialog>;
}
const relatedGroups = {
  customers: [
    { id:'projects', label:'Projects', module:'projects', key:'customerId' },
    { id:'estimates', label:'Quotations', module:'estimates', key:'customerId' },
    { id:'invoices', label:'Invoices', module:'invoices', key:'customerId' },
    { id:'payments', label:'Payments', module:'payments', key:'customerId' },
    { id:'communications', label:'Communication', module:'communications', key:'customerId' }
  ],
  projects: [
    { id:'stages', label:'Stages', module:'projects', key:'projectId' },
    { id:'tasks', label:'Tasks', module:'projects', key:'projectId' },
    { id:'designs', label:'Drawings', module:'designs', key:'projectId' },
    { id:'materialPlans', label:'Material plans', module:'materials', key:'projectId' },
    { id:'materialSupplies', label:'Supply records', module:'materials', key:'projectId' },
    { id:'dailyWork', label:'Daily work', module:'site', key:'projectId' },
    { id:'issues', label:'Issues', module:'site', key:'projectId' },
    { id:'handovers', label:'Handover', module:'projects', key:'projectId' }
  ]
};
function RelatedRecords({ view, item, records, onNavigate }) {
  const groups = relatedGroups[view.id];
  const [active, setActive] = useState(0);
  if (!groups) return null;
  const group = groups[active];
  const entries = (records[group.id] || []).filter(record => record[group.key] === item.id);
  return <section className="ws-related"><h3>{view.id === 'customers' ? 'Customer workspace' : 'Project workspace'}</h3><p>Linked records in this temporary preview.</p><div className="ws-related-tabs" role="tablist" aria-label="Related records">{groups.map((entry,index) => { const count=(records[entry.id] || []).filter(record => record[entry.key] === item.id).length; return <button type="button" key={entry.id} role="tab" aria-selected={index===active} onClick={()=>setActive(index)}>{entry.label} <span>{count}</span></button>; })}</div>{entries.length ? <ul className="ws-related-list">{entries.map(record => <li key={record.id}><span><strong>{record.name || (record.materialId ? getLabel('materials',record.materialId,records) : group.label)}</strong><small>{[record.status,record.date || record.plannedDate,record.progress !== undefined && record.progress !== '' ? `${record.progress}%` : ''].filter(Boolean).join(' · ') || 'Preview record'}</small></span></li>)}</ul> : <p className="ws-related-empty">No linked {group.label.toLowerCase()} in this preview.</p>}<button type="button" className="ws-link" onClick={() => onNavigate(group.module,group.id)}>Open {group.label.toLowerCase()} →</button></section>;
}
function DesignReview({ item, review, setReview, reviewNote, setReviewNote, onReview }) {
  const actions = item.status === 'Under Review' ? ['Approved','Revision Requested','Rejected'] : ['Draft','Revision Requested','Rejected'].includes(item.status) ? ['Under Review'] : [];
  const submit = event => { event.preventDefault(); if (['Rejected','Revision Requested'].includes(review) && !reviewNote.trim()) return; onReview(review, reviewNote.trim()); setReview(''); setReviewNote(''); };
  return <section className="ws-review"><h3>Design review</h3><p>Session-only review history. These actions do not record a real approval.</p>{item.history?.length > 0 && <ol className="ws-history">{item.history.map((entry,index)=><li key={index}><strong>{entry.status}</strong><small>{new Date(entry.date).toLocaleString('en-IN')} {entry.note ? `· ${entry.note}` : ''}</small></li>)}</ol>}{!review && actions.length > 0 && <div className="ws-review-actions">{actions.map(action => <button key={action} type="button" className="ws-button ws-secondary" onClick={()=>setReview(action)}>{action === 'Under Review' ? 'Submit for review' : action === 'Approved' ? 'Approve' : action === 'Rejected' ? 'Reject' : 'Request revision'}</button>)}</div>}{review && <form onSubmit={submit} className="ws-review-form"><label>Note {['Rejected','Revision Requested'].includes(review) && '*'}<textarea rows="2" required={['Rejected','Revision Requested'].includes(review)} value={reviewNote} onChange={e => setReviewNote(e.target.value)} placeholder="Add review details"/></label><div className="ws-actions"><button type="button" className="ws-button ws-secondary" onClick={()=>{setReview('');setReviewNote('');}}>Cancel</button><button type="submit" className="ws-button ws-primary">Confirm {review.toLowerCase()}</button></div></form>}</section>;
}
function RecordDetails({ view, item, records, onClose, onEdit, onDelete, onRevise, onNavigate, onReview }) {
  const approvedDrawing = view.id === 'designs' && item.status === 'Approved';
  const warning = approvedDrawing ? 'Approved drawings cannot be edited or removed. Create a revision to preserve this version.' : referenceWarning(view, item, records);
  const versions = view.id === 'designs' ? (records.designs || []).filter(record => (record.familyId || record.id) === (item.familyId || item.id)) : [];
  const [confirm, setConfirm] = useState(false);
  const [review, setReview] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  return <Dialog title={`${view.singular.charAt(0).toUpperCase()+view.singular.slice(1)} details`} onClose={onClose}><div className="ws-details">{['materials','materialPlans','materialSupplies'].includes(view.id) && <div className="material-detail-image"><MaterialImage large material={view.id === 'materials' ? item : (records.materials || []).find(m=>m.id===item.materialId)}/><div><strong>Material image</strong><p>Example or session-only image; not a verified product.</p></div></div>}<dl>{view.fields.filter(field => !['file','items'].includes(field.type)).map(field => <div key={field.name}><dt>{field.label}</dt><dd>{displayValue(view, item, field.name, records)}</dd></div>)}</dl>{item.items?.length > 0 && <LineItemsSummary items={item.items}/>}{!item.attachment && item.sampleImage === sampleDrawingImage && <div><img className="dl-sample-detail" src={sampleDrawingImage} alt="Illustrative floor plan, not a construction drawing"/><p className="dl-sample-caption">Fictional illustration for preview only, not a construction drawing.</p></div>}<PreviewFile file={item.attachment}/><RelatedRecords view={view} item={item} records={records} onNavigate={onNavigate}/>{versions.length > 0 && <div className="ws-version-history"><h3>Version history</h3><ul>{versions.map(version => <li key={version.id}><strong>{version.version}</strong><span>{version.status}{version.id === item.id ? ' · Viewing' : ''}</span></li>)}</ul></div>}{view.id === 'designs' && <DesignReview item={item} review={review} setReview={setReview} reviewNote={reviewNote} setReviewNote={setReviewNote} onReview={onReview}/>} {warning && <p className="ws-form-note">{warning}</p>}{confirm ? <div className="ws-confirm" role="alert"><p>Remove this temporary preview record?</p><button type="button" className="ws-button ws-secondary" onClick={() => setConfirm(false)}>Keep</button><button type="button" className="ws-button ws-danger" onClick={onDelete}>Remove</button></div> : <div className="ws-actions">{view.id === 'designs' && <button type="button" className="ws-button ws-secondary" onClick={onRevise}>Create revision</button>}<button type="button" className="ws-button ws-secondary" onClick={onEdit} disabled={approvedDrawing}>Edit</button><button type="button" className="ws-button ws-danger" onClick={() => setConfirm(true)} disabled={!!warning}><Trash2 size={15}/> Remove</button></div>}</div></Dialog>;
}
const attendanceStatuses = ['Present','Absent','Half Day','Leave','Holiday'];
function BulkAttendance({ records, onClose, onSave }) {
  const [projectId,setProjectId] = useState('');
  const [date,setDate] = useState('');
  const [rows,setRows] = useState({});
  const [confirm,setConfirm] = useState(false);
  const [error,setError] = useState('');
  const workers = (records.workers || []).filter(worker => worker.status === 'Active');
  useEffect(() => {
    const existing = (records.attendance || []).filter(entry => entry.projectId === projectId && entry.date === date);
    setRows(Object.fromEntries(existing.map(entry => [entry.workerId, { status: entry.status, overtime: entry.overtime || '' }])));
    setConfirm(false); setError('');
  }, [projectId,date,records.attendance]);
  const existing = (records.attendance || []).filter(entry => entry.projectId === projectId && entry.date === date && workers.some(worker => worker.id === entry.workerId) && rows[entry.workerId]?.status);
  const setRow = (id, patch) => { setRows(old => ({...old,[id]:{ ...old[id], ...patch }})); setError(''); setConfirm(false); };
  function submit(event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const selected = workers.filter(worker => rows[worker.id]?.status);
    if (!selected.length) { setError('Choose a status for at least one worker.'); return; }
    if (existing.length && !confirm) { setError('Confirm replacement of existing attendance entries first.'); return; }
    onSave(selected.map(worker => ({ projectId, date, workerId:worker.id, status:rows[worker.id].status, overtime: rows[worker.id].overtime || '' })));
  }
  return <Dialog title="Bulk attendance" onClose={onClose}><form className="ws-form" onSubmit={submit}><p className="ws-form-note">Temporary preview only. No attendance is saved after refresh. Leave a worker blank to skip them.</p><div className="ws-fields"><label>Project *<select name="bulkProject" value={projectId} required onChange={e => setProjectId(e.target.value)}><option value="">Select project</option>{(records.projects || []).map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label>Date *<input name="bulkDate" type="date" required value={date} onChange={e => setDate(e.target.value)}/></label></div>{!workers.length ? <p className="ws-empty-inline">Add active workers in the Workers tab first.</p> : <div className="ws-bulk-list">{workers.map(worker => <div className="ws-bulk-row" key={worker.id}><div><strong>{worker.name}</strong><small>{worker.category || 'Worker'}</small></div><label><span className="sr-only">Status for {worker.name}</span><select aria-label={`Status for ${worker.name}`} disabled={!projectId || !date} value={rows[worker.id]?.status || ''} onChange={e => setRow(worker.id,{status:e.target.value})}><option value="">Skip worker</option>{attendanceStatuses.map(status => <option key={status}>{status}</option>)}</select></label><label><span className="sr-only">Overtime for {worker.name}</span><input aria-label={`Overtime for ${worker.name}`} type="number" min="0" max="24" step="0.5" placeholder="OT hours" disabled={!rows[worker.id]?.status || !projectId || !date} value={rows[worker.id]?.overtime || ''} onChange={e => setRow(worker.id,{overtime:e.target.value})}/></label></div>)}</div>}{existing.length > 0 && <label className="ws-bulk-confirm"><input type="checkbox" checked={confirm} onChange={e => {setConfirm(e.target.checked); setError('');}}/> Replace {existing.length} existing preview {existing.length === 1 ? 'entry' : 'entries'} for this project and date.</label>}{error && <p role="alert" className="ws-error">{error}</p>}<div className="ws-actions"><button type="button" className="ws-button ws-secondary" onClick={onClose}>Cancel</button><button type="submit" className="ws-button ws-primary" disabled={!workers.length}>Update preview</button></div></form></Dialog>;
}
function PreviewReports({ records }) {
  const [type,setType] = useState('projects');
  const [projectId,setProjectId] = useState('');
  const [from,setFrom] = useState('');
  const [to,setTo] = useState('');
  const [message,setMessage] = useState('');
  const matchingProject = value => !projectId || value === projectId;
  const matchingDate = value => (!from || value >= from) && (!to || value <= to);
  const configs = {
    projects: { title:'Project overview', columns:['Project','Customer','Location','Status','Stages','Open issues'], description:'Current temporary project records; date filters do not apply.', rows: (records.projects || []).filter(project => matchingProject(project.id)).map(project => [project.name,getLabel('customers',project.customerId,records),project.location,project.status,String((records.stages || []).filter(stage => stage.projectId === project.id).length),String((records.issues || []).filter(issue => issue.projectId === project.id && !['Resolved','Closed'].includes(issue.status)).length)]) },
    materials: { title:'Material planning', columns:['Project','Material','Unit','Planned','Net supplied','Remaining'], description:'Current plans and all recorded deliveries minus returns; date filters do not apply.', rows: (records.materialPlans || []).filter(plan => matchingProject(plan.projectId)).map(plan => [getLabel('projects',plan.projectId,records),getLabel('materials',plan.materialId,records),(records.materials || []).find(item => item.id === plan.materialId)?.unit || '—',plan.quantity,String(netSupplied(records,plan.projectId,plan.materialId)),String(remainingQuantity(plan.quantity,netSupplied(records,plan.projectId,plan.materialId)))]) },
    attendance: { title:'Attendance', columns:['Date','Project','Worker','Status','Overtime'], description:'Temporary attendance entries filtered by their recorded date.', rows: (records.attendance || []).filter(entry => matchingProject(entry.projectId) && matchingDate(entry.date)).map(entry => [entry.date,getLabel('projects',entry.projectId,records),getLabel('workers',entry.workerId,records),entry.status,entry.overtime || '—']) },
    site: { title:'Daily work', columns:['Date','Project','Work completed','Supervisor'], description:'Temporary daily work entries filtered by their recorded date.', rows: (records.dailyWork || []).filter(entry => matchingProject(entry.projectId) && matchingDate(entry.date)).map(entry => [entry.date,getLabel('projects',entry.projectId,records),entry.name,entry.supervisor || '—']) }
  };
  const report = configs[type];
  const dateError = from && to && from > to;
  const exportReport = () => {
    if (typeof URL.createObjectURL !== 'function') { setMessage('Preview export is not supported in this browser.'); return; }
    const csv = previewCsv(report.columns, report.rows);
    const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const anchor = document.createElement('a'); anchor.href=url; anchor.download=`acw-preview-report-${type}.csv`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    setMessage('Preview report prepared; it is not an official document.');
  };
  return <section className="erp-panel ws-report"><div className="panel-heading"><div><h2>Report previews</h2><p>Explore temporary session data. No official or financial reports are generated.</p></div></div><div className="ws-report-body"><div className="ws-report-filters"><label>Report<select value={type} onChange={e=>{setType(e.target.value);setFrom('');setTo('');setMessage('');}}><option value="projects">Project overview</option><option value="materials">Material planning</option><option value="attendance">Attendance</option><option value="site">Daily work</option></select></label><label>Project<select value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">All projects</option>{(records.projects || []).map(project=><option key={project.id} value={project.id}>{project.name}</option>)}</select></label>{['attendance','site'].includes(type) && <><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></>}</div><p className="ws-report-basis">{report.description}</p>{dateError && <p role="alert" className="ws-error">The end date must be on or after the start date.</p>}{message && <p className="ws-notice" role="status">{message}</p>}{!dateError && (report.rows.length ? <><div className="ws-table-wrap"><table className="ws-table"><thead><tr>{report.columns.map(column=><th key={column} scope="col">{column}</th>)}</tr></thead><tbody>{report.rows.map((row,index)=><tr key={index}>{row.map((cell,i)=><td key={i}>{cell || '—'}</td>)}</tr>)}</tbody></table></div><div className="ws-report-footer"><span>{report.rows.length} preview {report.rows.length === 1 ? 'row' : 'rows'}</span><button className="ws-button ws-secondary" type="button" onClick={exportReport}><Download size={14}/> Export preview report</button></div></> : <p className="ws-empty-inline">No matching preview records. Add records in the relevant workspace to see them here.</p>)}</div></section>;
}
export function WorkspaceModule({ module }) {
  const views = getViews(module);
  const navigate = useNavigate();
  const location = useLocation();
  const { records, upsert, remove, saveAttendanceBatch } = useWorkspace();
  const [tab, setTab] = useState(() => { const index = views.findIndex(entry => entry.id === location.state?.workspaceView); return index >= 0 ? index : 0; });
  const [query, setQuery] = useState(() => location.state?.searchQuery || '');
  const [sort, setSort] = useState({ key: '', ascending: true });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);
  const [notice, setNotice] = useState('');
  const [bulk, setBulk] = useState(false);
  const [drawingProject,setDrawingProject] = useState(() => {const id=location.state?.projectScope || new URLSearchParams(location.search).get('project'); return (records.projects || []).some(project=>project.id===id) ? id : 'all';});
  const [drawingCategory,setDrawingCategory] = useState('All drawings');
  const [drawingLayout,setDrawingLayout] = useState('cards');
  const [materialProject,setMaterialProject] = useState(() => (records.projects||[]).some(p=>p.id===location.state?.projectScope) ? location.state.projectScope : 'all');
  const [materialCategory,setMaterialCategory] = useState('all');
  const [builder,setBuilder] = useState(() => { if (module !== 'estimates') return null; const params=new URLSearchParams(location.search); const project=(records.projects || []).find(p=>p.id===params.get('project')); return params.get('builder') === 'new' && project ? {initialProject:project.id} : null; });
  const view = views[tab] || views[0];
  const isDrawingLibrary = module === 'designs' && tab === 0;
  const list = useMemo(() => {
    if (!view) return [];
    const result = (records[view.id] || []).filter(item => (module !== 'materials' || ((view.id === 'materials' || materialProject === 'all' || item.projectId === materialProject) && (materialCategory === 'all' || (view.id === 'materials' ? item.category : (records.materials || []).find(m=>m.id===item.materialId)?.category) === materialCategory))) && (!isDrawingLibrary || ((drawingProject === 'all' || item.projectId === drawingProject) && (drawingCategory === 'All drawings' || item.category === drawingCategory))) && (view.title !== 'Floor plans' || ['Site plan','Ground floor','First floor','Second floor','Additional floor','Terrace'].includes(item.floor)) && view.columns.some(key => displayValue(view, item, key, records).toLowerCase().includes(query.trim().toLowerCase())));
    if (sort.key) result.sort((a, b) => displayValue(view, a, sort.key, records).localeCompare(displayValue(view, b, sort.key, records), undefined, { numeric: true }) * (sort.ascending ? 1 : -1));
    return result;
  }, [view, records, query, sort, isDrawingLibrary, drawingProject, drawingCategory, module, materialProject, materialCategory]);
  if (!view) return null;
  const pages = Math.max(1, Math.ceil(list.length / 8));
  const currentPage = Math.min(page, pages);
  const changeTab = index => { setTab(index); setQuery(''); setPage(1); setSort({ key:'', ascending:true }); setNotice(''); };
  const changeSort = key => { setSort(old => ({key, ascending: old.key === key ? !old.ascending : true})); setPage(1); };
  if (module === 'estimates' && builder) return <EstimateBuilder key={builder.initial?.id || builder.initialProject || 'new'} records={records} initial={builder.initial} initialProject={builder.initialProject} onCancel={()=>{setBuilder(null);if(location.search) navigate('/erp/estimates',{replace:true});}} onSave={value=>{upsert('estimates',value);setBuilder(null);setPage(1);setNotice('Estimate draft updated in this session only; it has not been issued or saved.');if(location.search) navigate('/erp/estimates',{replace:true});}}/>;
  if (module === 'site' && tab === 0) return <section className="erp-panel ws-panel"><div className="erp-tabs" role="tablist" aria-label="Site Operations views">{views.map((entry,i) => <button type="button" role="tab" aria-selected={tab===i} key={entry.id} onClick={() => changeTab(i)}>{entry.title}</button>)}</div><SiteReports/></section>;
  const exportPreview = () => {
    if (typeof URL.createObjectURL !== 'function') { setNotice('Preview export is not supported in this browser.'); return; }
    const csv = previewCsv(view.columns.map(key => fieldLabel(view,key)), list.map(item => view.columns.map(key => displayValue(view,item,key,records))));
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `acw-preview-${view.id}.csv`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Preview CSV prepared. It is not an official document.');
  };
  return <>{module === 'reports' && <PreviewReports records={records}/>}<section className="erp-panel ws-panel"><div className="panel-heading ws-heading"><div><h2>{isDrawingLibrary ? 'House plans library' : view.title}</h2><p>{view.description || `Explore ${view.title.toLowerCase()} using temporary preview records.`}</p></div><div className="ws-heading-actions">{view.id === 'attendance' && <button type="button" className="ws-button ws-secondary" onClick={() => setBulk(true)}>Bulk attendance</button>}<button type="button" className="ws-button ws-primary" onClick={() => { setEditing(view.id==='materialPlans' && materialProject!=='all' ? {projectId:materialProject} : {}); setNotice(''); }}><Plus size={16}/> Add {view.singular}</button>{view.id === 'estimates' && <button type="button" className="ws-button ws-secondary" onClick={()=>{setBuilder({});setNotice('')}}>Open estimate builder</button>}</div></div>
    {views.length > 1 && <div className="erp-tabs" role="tablist" aria-label={`${module === 'materials' ? 'Materials' : module === 'designs' ? 'House Designs' : module === 'site' ? 'Site Operations' : module} views`}>{views.map((entry,i) => <button type="button" role="tab" aria-selected={tab===i} key={`${entry.id}-${i}`} onClick={() => changeTab(i)}>{entry.title}</button>)}</div>}
    {module==='materials' && <MaterialInsights viewId={view.id} records={records} project={materialProject} setProject={value=>{setMaterialProject(value);setPage(1)}} category={materialCategory} setCategory={value=>{setMaterialCategory(value);setPage(1)}}/>}
    {view.id === 'siteVisits' && <SiteVisitCalendar visits={records.siteVisits || []} projects={records.projects || []} onOpen={setDetails}/>}
    {isDrawingLibrary && <><p className="dl-warning">Drawings and review statuses are session-only previews, not actual approvals. Files disappear on refresh. Drawing records here are separate from the <Link to="/erp/documents">project file library</Link>.</p><DrawingFilters items={records.designs || []} projects={records.projects || []} projectId={drawingProject} onProject={id=>{setDrawingProject(id);setPage(1)}} category={drawingCategory} onCategory={value=>{setDrawingCategory(value);setPage(1)}} layout={drawingLayout} onLayout={setDrawingLayout}/></>}
    <div className="ws-toolbar"><div className="erp-search"><Search size={17}/><input aria-label={`Search ${view.title}`} placeholder={`Search ${view.title.toLowerCase()}...`} value={query} onChange={e => { setQuery(e.target.value); setPage(1); }}/></div><div className="ws-toolbar-end"><span>{list.length} preview {list.length === 1 ? 'record' : 'records'}</span><button type="button" className="ws-button ws-secondary" onClick={exportPreview} disabled={!list.length}><Download size={14}/> Export preview CSV</button></div></div>
    {notice && <p className="ws-notice" role="status">{notice}</p>}
    {list.length ? <>{isDrawingLibrary && drawingLayout === 'cards' ? <DrawingCards items={list.slice((currentPage-1)*8,currentPage*8)} projects={records.projects || []} onOpen={setDetails}/> : view.id === 'customers' ? <div className="ws-customer-grid">{list.slice((currentPage-1)*8,currentPage*8).map(item => { const count=(records.projects || []).filter(project=>project.customerId===item.id).length; const initials=item.name?.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase(); return <article className="ws-customer-card" key={item.id}><Link className="ws-customer-card-link" to={`/erp/customers/${encodeURIComponent(item.id)}`}><span className="ws-customer-avatar">{initials}</span><span><strong>{item.name}</strong><small>{item.city || 'City not specified'} · {item.status || 'Status not specified'}</small></span><ArrowUpRight size={16}/></Link><div className="ws-customer-card-foot"><span>{count} linked {count === 1 ? 'project' : 'projects'}</span><button type="button" className="ws-link" onClick={()=>setDetails(item)}>View</button></div></article>; })}</div> : <div className="ws-table-wrap"><table className="ws-table"><thead><tr>{view.columns.map(key => <th key={key} scope="col"><button onClick={() => changeSort(key)}>{fieldLabel(view,key)}{sort.key === key && (sort.ascending ? <ArrowUp size={12}/> : <ArrowDown size={12}/>)}</button></th>)}<th scope="col">Actions</th></tr></thead><tbody>{list.slice((currentPage-1)*8,currentPage*8).map(item => <tr key={item.id}>{view.columns.map(key => <td key={key} className={key === 'remaining' && remainingQuantity(item.quantity,netSupplied(records,item.projectId,item.materialId)) < 0 ? 'ws-over' : ''}>{((view.id === 'materials' && key === 'name') || (['materialPlans','materialSupplies'].includes(view.id) && key === 'materialId')) ? <MaterialName material={view.id === 'materials' ? item : (records.materials || []).find(m=>m.id===item.materialId)}/> : displayValue(view,item,key,records)}</td>)}<td><button className="ws-link" onClick={() => setDetails(item)}>View</button>{view.id === 'estimates' && <button type="button" className="ws-link eb-table-action" aria-label={`Build estimate ${item.name}`} onClick={()=>setBuilder({initial:item})}>Builder</button>}{view.id === 'materialPlans' && <span className="mi-actions"><button type="button" className="ws-link" aria-label={`Record delivery for ${getLabel('materials',item.materialId,records)}`} onClick={()=>{setTab(2);setPage(1);setQuery('');setEditing({projectId:item.projectId,materialId:item.materialId,kind:'Delivery'});setNotice('')}}>+ Delivery</button><button type="button" className="ws-link" aria-label={`Record return for ${getLabel('materials',item.materialId,records)}`} onClick={()=>{setTab(2);setPage(1);setQuery('');setEditing({projectId:item.projectId,materialId:item.materialId,kind:'Return'});setNotice('')}}>Return</button></span>}</td></tr>)}</tbody></table></div>}<div className="ws-pagination"><span>Page {currentPage} of {pages}</span><div><button disabled={currentPage <= 1} onClick={() => setPage(currentPage-1)}>Previous</button><button disabled={currentPage >= pages} onClick={() => setPage(currentPage+1)}>Next</button></div></div></> : <div className="erp-empty"><FileText size={32}/><h3>{query || (isDrawingLibrary && (drawingProject !== 'all' || drawingCategory !== 'All drawings')) || (module === 'materials' && (materialProject !== 'all' || materialCategory !== 'all')) ? 'No matching records' : `No ${view.title.toLowerCase()} yet`}</h3><p>{query || (isDrawingLibrary && (drawingProject !== 'all' || drawingCategory !== 'All drawings')) || (module === 'materials' && (materialProject !== 'all' || materialCategory !== 'all')) ? 'Try another search, project or category.' : 'Add a temporary record to explore this interface. Changes are not saved; fictional samples return after refresh.'}</p>{query && <button onClick={() => setQuery('')}>Clear search</button>}</div>}
    {bulk && <BulkAttendance records={records} onClose={() => setBulk(false)} onSave={entries => { saveAttendanceBatch(entries); setBulk(false); setPage(1); setNotice(`${entries.length} attendance preview ${entries.length === 1 ? 'entry' : 'entries'} updated for this session only.`); }}/>}
    {editing && <RecordForm view={view} initial={editing} records={records} onClose={() => setEditing(null)} onSave={values => { const { _revision, ...record } = values; if (view.id === 'designs' && (!editing?.id || editing.status !== record.status)) record.history = [...(record.history || []), { status: record.status, note: editing?._revision ? 'New revision created' : editing?.id ? 'Status changed in preview form' : 'Drawing added to preview', date: new Date().toISOString() }]; upsert(view.id, record); setEditing(null); setNotice('Preview updated for this session only.'); setPage(1); }}/>}
    {details && <RecordDetails view={view} item={details} records={records} onClose={() => setDetails(null)} onNavigate={(target, viewId) => { setDetails(null); if (target === module) { const index = views.findIndex(entry => entry.id === viewId); if (index >= 0) changeTab(index); } else { navigate(`/erp/${target}`, { state: { workspaceView: viewId } }); } }} onEdit={() => { setEditing(details); setDetails(null); }} onRevise={() => { setEditing({ ...details, id: undefined, familyId: details.familyId || details.id, version: '', status: 'Draft', attachment: null, sampleImage: undefined, history: [], _revision: true }); setDetails(null); }} onReview={(status,note) => { const next = { ...details, status, history: [...(details.history || []), { status, note, date: new Date().toISOString() }] }; upsert(view.id, next); setDetails(next); setNotice('Review status updated in this temporary preview only.'); }} onDelete={() => { if (view.id === 'materialSupplies' && netSupplied(records, details.projectId, details.materialId, details.id) < 0) { setNotice('Remove related returns before removing this delivery.'); } else { remove(view.id, details.id); setNotice('Preview record removed.'); setPage(1); } setDetails(null); }}/>}
  </section></>;
}
