const DAY=86400000;
export function dateValue(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||'')) return null;
  const time=Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===value ? time : null;
}
export function timelineRows(stages) {
  const rows=stages.map(stage=>({stage,start:dateValue(stage.plannedStart),end:dateValue(stage.plannedDate)}));
  rows.sort((a,b)=>(a.start ?? a.end ?? Infinity)-(b.start ?? b.end ?? Infinity));
  const points=rows.flatMap(row=>[row.start,row.end]).filter(value=>value!==null);
  if (!points.length) return rows.map(row=>({...row,position:null,width:null,rangeValid:false}));
  const first=Math.min(...points),last=Math.max(...points),span=Math.max(DAY,last-first);
  return rows.map(row=>{const point=row.start ?? row.end;if(point===null)return {...row,position:null,width:null,rangeValid:false};const invalidRange=row.start!==null && row.end!==null && row.end<row.start;const rangeValid=row.start!==null && row.end!==null && !invalidRange;return {...row,invalidRange,position:Math.max(0,Math.min(100,(point-first)/span*100)),width:rangeValid?Math.max(1,(row.end-row.start)/span*100):null,rangeValid};});
}
