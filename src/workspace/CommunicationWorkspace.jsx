import React, { useState } from 'react';
import { useWorkspace } from './Workspace';
import { customerProjects } from './customerReport';
import ReportComposer from './ReportComposer';

export default function CommunicationWorkspace() {
  const {records}=useWorkspace();
  const [customerId,setCustomerId]=useState(''); const [dirty,setDirty]=useState(false); const [pending,setPending]=useState(null);
  const changeCustomer=id=>{if(id===customerId)return;if(dirty){setPending({id});return}setCustomerId(id)};
  const customer=(records.customers||[]).find(c=>c.id===customerId);
  return <><section className="cw-panel rc-customer-select"><span className="cw-overline">MESSAGE COMPOSER · PREVIEW</span><h2>Choose a customer</h2><p>Changing customer resets the project, message and recipient number in this composer.</p><label className="cw-field">Customer<select aria-label="Message customer" value={customer?.id || ''} onChange={e=>changeCustomer(e.target.value)}><option value="">Select a customer</option>{(records.customers||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{pending && <div role="alert" className="rc-confirm"><p>Changing customer will discard the current message, number and selections.</p><button type="button" className="ws-button ws-secondary" onClick={()=>setPending(null)}>Keep editing</button><button type="button" className="ws-button ws-danger" onClick={()=>{setCustomerId(pending.id);setDirty(false);setPending(null)}}>Change customer</button></div>}{!(records.customers||[]).length && <p>Add a temporary customer and project first.</p>}</section>{customer && <ReportComposer key={customer.id} customer={customer} projects={customerProjects(records,customer.id)} records={records} onDirtyChange={setDirty}/>}</>;
}
