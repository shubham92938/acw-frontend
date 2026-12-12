import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Dialog, useWorkspace } from './Workspace';
import { searchPreviewRecords } from './globalSearch';
import './globalSearch.css';

export default function GlobalSearch() {
  const {records}=useWorkspace(); const [open,setOpen]=useState(false); const [query,setQuery]=useState('');
  const matches=searchPreviewRecords(records,query);
  const close=()=>{setOpen(false);setQuery('')};
  return <><button type="button" className="gs-trigger" aria-label="Search workspace" onClick={()=>setOpen(true)}><Search size={16}/><span>Search workspace</span></button>{open && <Dialog title="Search workspace previews" onClose={close}><div className="gs-body"><p>Search temporary customers, projects, drawings, files, site work, materials and estimate drafts. Results stay in this browser and are not access controls.</p><label>Search preview records<input type="search" autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name, project or category" aria-label="Search workspace records"/></label>{query.trim() ? matches.length ? <ul className="gs-results">{matches.map(result=><li key={result.key}><Link to={result.to} state={result.state} onClick={close}><span><strong>{result.title}</strong><small>{result.subtitle}</small></span><span>{result.type} →</span></Link></li>)}</ul> : <p className="gs-empty">No matching preview records.</p> : <p className="gs-empty">Type a name or project to start searching.</p>}<small>Showing up to 12 matches. Search covers preview records only.</small></div></Dialog>}</>;
}
