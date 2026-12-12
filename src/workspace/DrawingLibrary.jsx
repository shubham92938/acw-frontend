import React, { useEffect, useState } from 'react';
import { FileText, PencilRuler } from 'lucide-react';
import './drawingLibrary.css';

export const drawingCategories=['All drawings','Architectural','Elevation','3D render','Structural','Electrical','Plumbing','Other'];
export const sampleDrawingImage = '/images/samples/floor-plan.svg';
export function DrawingPreview({item}) {
  const [url,setUrl] = useState('');
  useEffect(()=>{if(!item.attachment?.type?.startsWith('image/') || typeof URL.createObjectURL!=='function')return;const next=URL.createObjectURL(item.attachment);setUrl(next);return()=>URL.revokeObjectURL(next)},[item.attachment]);
  const sample=!item.attachment && item.sampleImage===sampleDrawingImage;
  const src=item.attachment ? url : sample ? sampleDrawingImage : '';
  return <div className="dl-preview"><div className="dl-preview-head"><span>{item.category || 'Drawing'} · {item.attachment ? item.attachment.type === 'application/pdf' ? 'PDF' : 'IMAGE' : sample ? 'EXAMPLE' : 'NO FILE'}</span><strong>v{item.version || '—'}</strong></div>{src ? <img src={src} alt={sample ? 'Illustrative sample floor plan, not a construction drawing' : `Preview of ${item.name}`}/> : <div className="dl-placeholder">{item.attachment?.type==='application/pdf' ? <FileText size={19}/> : <PencilRuler size={19}/>}<span>{item.attachment?.type==='application/pdf' ? 'Open details to preview PDF' : 'No drawing file attached'}</span></div>}</div>;
}
export function DrawingFilters({items, projects, projectId, onProject, category, onCategory, layout, onLayout}) {
  const scoped=items.filter(item=>projectId==='all'||item.projectId===projectId);
  return <div className="dl-filters"><div className="dl-top"><label>Project<select aria-label="Filter drawings by project" value={projectId} onChange={e=>onProject(e.target.value)}><option value="all">All projects</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div className="dl-layout" aria-label="Drawing display"><button type="button" aria-pressed={layout==='cards'} onClick={()=>onLayout('cards')}>Cards</button><button type="button" aria-pressed={layout==='table'} onClick={()=>onLayout('table')}>Table</button></div></div><div className="dl-categories" aria-label="Drawing categories">{drawingCategories.map(c=><button type="button" aria-pressed={category===c} key={c} onClick={()=>onCategory(c)}>{c} <span>({c==='All drawings'?scoped.length:scoped.filter(item=>item.category===c).length})</span></button>)}</div></div>;
}
export function DrawingCards({items,projects,onOpen}) {
  return <div className="dl-grid">{items.map(item=><article className="dl-card" key={item.id}><DrawingPreview item={item}/><div className="dl-card-body"><div className="dl-title"><h3>{item.name}</h3><span className="dl-status">{item.status || 'Not set'} · preview</span></div><p>{projects.find(project=>project.id===item.projectId)?.name || 'Unavailable project'}</p><p>{item.floor || 'Floor not specified'} · {item.category || 'Category not specified'}</p><div className="dl-card-foot"><button type="button" className="ws-link" aria-label={`View ${item.name} version ${item.version || 'not specified'}`} onClick={()=>onOpen(item)}>View</button><span>Preview, review & revisions</span></div></div></article>)}</div>;
}
