import React, { useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import { PreviewFile, useWorkspace } from './Workspace';
import './projectFiles.css';
import { fileProblem } from './projectFileValidation';

const kinds=['House image','Drawing','Quotation','Photo','Invoice','Receipt','Other'];
const sampleImages=new Set(['/images/home-hero.jpg','/images/hero.jpg','/images/samples/floor-plan.svg','/images/samples/quotation.svg']);
export function SampleFile({doc}) { return sampleImages.has(doc.sampleImage) ? <img className="pf-sample-preview" src={doc.sampleImage} alt={`Illustrative preview of ${doc.name}`}/> : <p>No file attached to this record.</p>; }
function Thumbnail({doc}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{if(!doc.attachment?.type?.startsWith('image/') || typeof URL.createObjectURL!=='function')return;const next=URL.createObjectURL(doc.attachment);setUrl(next);return()=>URL.revokeObjectURL(next)},[doc.attachment]);
  const src=doc.attachment ? url : sampleImages.has(doc.sampleImage) ? doc.sampleImage : '';
  return <div className="pf-thumbnail">{src?<img src={src} alt={`Preview of ${doc.name}`}/>:doc.attachment?.type==='application/pdf'?<FileText size={32}/>:<ImageIcon size={30}/>}</div>;
}
export default function ProjectFiles({customerId, projectScope='all'}) {
  const {records,upsert,remove}=useWorkspace();
  const projects=(records.projects||[]).filter(p=>!customerId || p.customerId===customerId);
  const scoped=projects.filter(p=>projectScope==='all'||p.id===projectScope);
  const [filter,setFilter]=useState('all');
  const [showForm,setShowForm]=useState(false);
  const [projectId,setProjectId]=useState(()=>projectScope!=='all' ? projectScope : projects.length===1 ? projects[0].id : '');
  const [name,setName]=useState(''); const [category,setCategory]=useState('House image'); const [file,setFile]=useState(null); const [error,setError]=useState(''); const [notice,setNotice]=useState(''); const [confirm,setConfirm]=useState('');
  const input=useRef(null);
  const filteredProjects=scoped.filter(p=>filter==='all'||p.id===filter);
  const ids=new Set(filteredProjects.map(p=>p.id));
  const docs=(records.documents||[]).filter(doc=>ids.has(doc.projectId));
  const projectName=id=>projects.find(project=>project.id===id)?.name || 'Unavailable project';
  function submit(e){e.preventDefault();const problem=fileProblem(file,category);if(!name.trim()){setError('Enter a title.');return}if(!scoped.some(p=>p.id===projectId)){setError('Select a project in this workspace.');return}if(problem){setError(problem);return}upsert('documents',{projectId,name:name.trim(),category,attachment:file});setName('');setFile(null);if(input.current) input.current.value='';setError('');setNotice('File added to this session only. It is not uploaded or saved.');setShowForm(false);}
  return <section className="pf-panel"><div className="pf-heading"><div><span className="pf-kicker">PROJECT LIBRARY · PREVIEW</span><h2>House images & project files</h2><p>Add house photos, drawings and quotation files to the right project.</p></div><button type="button" className="ws-button ws-primary" onClick={()=>{setShowForm(!showForm);setError('');setNotice('')}} disabled={!scoped.length}><Plus size={16}/> Add project file</button></div>
    <p className="pf-warning">Files stay in this browser session only and disappear on refresh. Do not use confidential files. Quotation files are unverified; adding one does not create an estimate or send it to a customer.</p>
    {!scoped.length?<p className="pf-empty">No projects available. Add a linked project first.</p>:<>{showForm&&<form className="pf-form" onSubmit={submit}><div className="pf-form-head"><Upload size={18}/><strong>Add a file to a project</strong></div><div className="pf-fields"><label>Project *<select aria-label="File project" required value={projectId} onChange={e=>{setProjectId(e.target.value);setError('')}}><option value="">Select a project</option>{scoped.map(p=><option key={p.id} value={p.id}>{p.name}{!customerId ? ` · ${(records.customers||[]).find(c=>c.id===p.customerId)?.name||'Unavailable customer'}` : ''}</option>)}</select></label><label>File type *<select aria-label="File type" value={category} onChange={e=>{setCategory(e.target.value);setError('')}}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label><label>Title *<input aria-label="File title" maxLength="120" required value={name} onChange={e=>{setName(e.target.value);setError('')}} placeholder="e.g. Front elevation"/></label><label>File *<input ref={input} aria-label="Project file" type="file" accept={category==='House image'?'image/jpeg,image/png':'image/jpeg,image/png,application/pdf'} onChange={e=>{setFile(e.target.files?.[0]||null);setError('')}}/><small>JPG, PNG or PDF · up to 5 MB. House images: JPG or PNG.</small></label></div>{error&&<p className="pf-error" role="alert">{error}</p>}<div className="pf-form-actions"><button type="button" className="ws-button ws-secondary" onClick={()=>{setShowForm(false);setError('')}}>Cancel</button><button type="submit" className="ws-button ws-primary">Add to preview</button></div></form>}
    <div className="pf-toolbar"><strong>{docs.length} {docs.length===1?'file':'files'}</strong>{scoped.length>1&&<label>Show project<select aria-label="Filter project files" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All projects</option>{scoped.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}</div>{notice&&<p role="status" className="pf-notice">{notice}</p>}{docs.length?<div className="pf-grid">{docs.map(doc=><article className="pf-card" key={doc.id}><Thumbnail doc={doc}/><div className="pf-card-body"><span className="pf-category">{doc.category||'Other'}{doc.sampleImage?' · FICTIONAL EXAMPLE':''}</span><h3>{doc.name}</h3><p>{projectName(doc.projectId)}</p>{doc.notes&&<small>{doc.notes}</small>}<details><summary>View file</summary>{doc.attachment?<PreviewFile file={doc.attachment}/>:<SampleFile doc={doc}/>}</details>{confirm===doc.id?<div className="pf-confirm"><p>Remove this temporary file record?</p><button type="button" onClick={()=>setConfirm('')}>Keep</button><button type="button" onClick={()=>{remove('documents',doc.id);setConfirm('');setNotice('File record removed from this session.')}}>Confirm remove</button></div>:<button type="button" className="pf-remove" onClick={()=>setConfirm(doc.id)}><Trash2 size={14}/> Remove</button>}</div></article>)}</div>:<p className="pf-empty">No files for this project selection yet.</p>}</>}
  </section>;
}
