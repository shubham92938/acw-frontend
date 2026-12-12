import React, { useMemo, useState } from 'react';
import './siteVisitCalendar.css';

// Dates remain local calendar dates; no timezone conversion is applied to records.
export default function SiteVisitCalendar({ visits, projects, onOpen }) {
  const [month, setMonth] = useState(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`; });
  const [projectId, setProjectId] = useState('all');
  const [year, monthNumber] = month.split('-').map(Number);
  const firstDay = new Date(year, monthNumber-1, 1).getDay();
  const days = new Date(year, monthNumber, 0).getDate();
  const projectNames = useMemo(() => new Map(projects.map(project=>[project.id, project.name])), [projects]);
  const visible = visits.filter(visit => visit.date?.startsWith(`${month}-`) && (projectId === 'all' || visit.projectId === projectId));
  return <section className="svc-calendar" aria-label="Site visit calendar"><div className="svc-header"><div><h3>Site visit calendar</h3><p>Session previews only; visits are not scheduled or notified.</p></div><div className="svc-filters"><label>Month<input type="month" value={month} onChange={e=>{if (e.target.value) setMonth(e.target.value)}}/></label><label>Project<select aria-label="Filter visit calendar by project" value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="all">All projects</option>{projects.map(project=><option value={project.id} key={project.id}>{project.name}</option>)}</select></label></div></div><div className="svc-grid" aria-label={`Visits for ${month}`}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><div className="svc-weekday" key={day}>{day}</div>)}{Array.from({length:firstDay},(_,i)=><span className="svc-blank" key={`empty-${i}`}/>)}{Array.from({length:days},(_,i)=>{const date=`${month}-${String(i+1).padStart(2,'0')}`;const entries=visible.filter(visit=>visit.date===date);return <div className="svc-day" key={date}><span>{i+1}</span>{entries.map(visit=><button type="button" key={visit.id} onClick={()=>onOpen(visit)} title={`${visit.name} · ${projectNames.get(visit.projectId) || 'Unavailable project'}`}><strong>{visit.name}</strong><small>{projectNames.get(visit.projectId) || 'Unavailable project'}</small></button>)}</div>})}</div><ul className="svc-mobile-list">{visible.map(visit=><li key={visit.id}><button type="button" onClick={()=>onOpen(visit)}><strong>{visit.date} · {visit.name}</strong><small>{projectNames.get(visit.projectId) || 'Unavailable project'}</small></button></li>)}</ul><p className="svc-count">{visible.length} preview {visible.length === 1 ? 'visit' : 'visits'} in this month and project selection.</p></section>;
}
