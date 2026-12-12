// Searches local preview records only; the result is a navigation hint, not authorization.
export function searchPreviewRecords(records, rawQuery, limit=12) {
  const query=String(rawQuery||'').trim().toLowerCase();
  if(!query)return [];
  const projects=records.projects||[], customers=records.customers||[];
  const projectFor=id=>projects.find(item=>item.id===id);
  const customerFor=id=>customers.find(item=>item.id===id);
  const entries=[];
  const add=(type,item,subtitle,to,state={})=>{if(!item?.name)return;const searchable=[item.name,subtitle].join(' ').toLowerCase();if(!searchable.includes(query))return;entries.push({key:`${type}:${item.id}`,type,title:item.name,subtitle,to,state,rank:item.name.toLowerCase().startsWith(query)?0:1});};
  customers.forEach(c=>add('Customer',c,c.city || 'Customer preview',`/erp/customers/${encodeURIComponent(c.id)}`));
  projects.forEach(p=>{const c=customerFor(p.customerId);if(c)add('Project',p,c.name,`/erp/customers/${encodeURIComponent(c.id)}?project=${encodeURIComponent(p.id)}`)});
  (records.designs||[]).forEach(item=>{const p=projectFor(item.projectId);if(p)add('Drawing',item,p.name,'/erp/designs',{workspaceView:'designs',projectScope:p.id,searchQuery:item.name})});
  (records.documents||[]).forEach(item=>{const p=projectFor(item.projectId);if(p)add('Project file',item,p.name,'/erp/documents',{projectScope:p.id,searchQuery:item.name})});
  (records.dailyWork||[]).forEach(item=>{const p=projectFor(item.projectId);if(p)add('Site work',item,p.name,'/erp/site',{workspaceView:'dailyWork',projectScope:p.id,searchQuery:item.name})});
  (records.materials||[]).forEach(item=>add('Material',item,item.category || 'Catalogue','/erp/materials',{workspaceView:'materials',searchQuery:item.name}));
  (records.estimates||[]).forEach(item=>{const p=projectFor(item.projectId);if(p)add('Estimate draft',item,p.name,'/erp/estimates',{searchQuery:item.name})});
  return entries.sort((a,b)=>a.rank-b.rank || a.title.localeCompare(b.title)).slice(0,limit);
}
