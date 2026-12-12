import { createSampleRecords } from './sampleData.js';

// Deterministic fictional records for exercising the interface at a larger scale.
// These are not ACW customers, projects, market prices, or financial records.
export function createExtendedSampleRecords() {
  const data = createSampleRecords();
  const stamp = n => String(n).padStart(3,'0');
  const fixtureMaterials = [
    ['Fine aggregate','Aggregate','CFT','55'],['Coarse aggregate','Aggregate','CFT','60'],['Concrete blocks','Masonry','Pieces','42'],
    ['Plywood formwork','Formwork','Sheets','1250'],['Binding wire','Reinforcement','kg','70'],['PVC conduit','Electrical','Length','90'],
    ['Electrical cable','Electrical','Metres','32'],['Water pipe','Plumbing','Length','250'],['Ceramic tiles','Finishes','Sq ft','65'],
    ['Primer','Finishes','Litres','140'],['Paint','Finishes','Litres','250'],['Waterproofing compound','Finishes','kg','180']
  ];
  fixtureMaterials.forEach(([name,category,unit,rate],i)=>data.materials.push({id:`demo-material-${stamp(i+1)}`,name:`Demo ${name}`,sampleImage:name === 'Coarse aggregate' ? '/images/materials/aggregate.jpg' : undefined,category,brand:'Example brand',unit,rate,status:'Active',notes:'Fictional rate for interface testing only.'}));
  for(let i=1;i<=16;i++) data.workers.push({id:`demo-worker-${stamp(i)}`,name:`Demo Worker ${stamp(i)}`,category:['Mason','Carpenter','Helper','Electrician'][i%4],contractor:'Demo Contractor',phone:'0000000000',status:'Active'});
  for(let i=1;i<=30;i++) {
    const n=stamp(i), customerId=`demo-customer-${n}`;
    data.customers.push({id:customerId,name:`Demo Customer ${n}`,phone:'0000000000',email:`demo-${n}@example.invalid`,city:'Example City',status:i%4===0?'Prospect':'Active',notes:'Fictional customer; not actual ACW data.'});
    data.enquiries.push({id:`demo-enquiry-${n}`,name:`Demo Enquiry ${n}`,phone:'0000000000',source:['Example website','Example referral','Example visit'][i%3],status:['New','Contacted','Qualified'][i%3],description:'Fictional enquiry for testing.'});
    data.communications.push({id:`demo-communication-${n}`,customerId,date:'2026-12-06',channel:['Call','Visit','Other'][i%3],name:`Demo update ${n}`,message:'Fictional note; no message sent.'});
  }
  const projectCount=40;
  for(let i=1;i<=projectCount;i++) {
    const n=stamp(i), customerId=`demo-customer-${stamp((i-1)%30+1)}`, projectId=`demo-project-${n}`;
    data.projects.push({id:projectId,customerId,name:`Demo Residence ${n}`,type:'Residential',location:'Example City',startDate:'2026-04-01',completionDate:'2027-03-31',status:['Planning','Design','In Progress','On Hold'][i%4],description:'Fictional project for interface testing.'});
    ['Foundation','Structure','Finishing'].forEach((name,j)=>data.stages.push({id:`demo-stage-${n}-${j}`,projectId,name,assignee:'Demo Supervisor',plannedStart:`2026-0${j+4}-01`,plannedDate:`2026-0${j+5}-15`,progress:String([100,45,0][j]),status:['Completed','In Progress','Not Started'][j]}));
    data.tasks.push({id:`demo-task-${n}`,projectId,name:'Demo site coordination',assignee:'Demo Supervisor',dueDate:'2026-12-20',status:'Open'});
    data.handovers.push({id:`demo-handover-${n}`,projectId,date:'2027-03-31',status:'Preparing',checklist:'Fictional checklist.'});
    const designId=`demo-design-${n}-1`;
    data.designs.push({id:designId,projectId,name:`Demo ground floor ${n}`,floor:'Ground floor',category:'Architectural',version:'1.0',status:'Draft',sampleImage:'/images/samples/floor-plan.svg',notes:'Fictional illustration; not a technical drawing.'}, {id:`demo-design-${n}-2`,projectId,name:`Demo elevation ${n}`,floor:'Elevation',category:'Elevation',version:'1.0',status:'Under Review',notes:'Fictional preview; no drawing file attached.'});
    data.designApprovals.push({id:`demo-approval-${n}`,projectId,designId,reviewer:'Demo Reviewer',method:'Meeting',date:'2026-12-05',status:'Under Review',decision:'Illustrative review only.'});
    for(let j=0;j<3;j++) {
      const material=data.materials[(i+j)%data.materials.length], planId=`demo-plan-${n}-${j}`, quantity=100+i*3+j*20, rate=material.rate || '0';
      data.materialPlans.push({id:planId,projectId,materialId:material.id,quantity:String(quantity),rate});
      data.materialSupplies.push({id:`demo-supply-${n}-${j}`,projectId,materialId:material.id,kind:'Delivery',quantity:String(Math.floor(quantity/2)),date:'2026-12-02',supplier:'Demo Supplier',rate,notes:'Fictional delivery record.'});
      data.dailyWork.push({id:`demo-work-${n}-${j}`,projectId,date:`2026-12-0${j+4}`,name:`Demo site activity ${j+1}`,supervisor:'Demo Supervisor',category:['Foundation','Concrete & RCC','Finishing'][j],labourCount:String(j+4),workHours:'7',materialsUsed:'Illustrative materials only',observations:'Fictional observation.',nextPlan:'Review next activity.'});
      data.attendance.push({id:`demo-attendance-${n}-${j}`,projectId,workerId:`demo-worker-${stamp((i+j-1)%16+1)}`,date:'2026-12-08',status:['Present','Half Day','Present'][j],overtime:'0'});
    }
    data.siteVisits.push({id:`demo-visit-${n}`,projectId,date:'2026-12-15',name:'Demo progress review',visitor:'Demo Visitor',observations:'Illustrative visit.'});
    data.issues.push({id:`demo-issue-${n}`,projectId,name:'Demo dimensions review',priority:'Medium',assignee:'Demo Supervisor',dueDate:'2026-12-16',status:'Open',description:'Fictional issue.'});
    data.delays.push({id:`demo-delay-${n}`,projectId,name:'Demo scheduling adjustment',reason:'Illustrative reason',revisedDate:'2026-12-18',impact:'Example only.'});
    data.changes.push({id:`demo-change-${n}`,projectId,name:'Demo layout change',status:'Requested',description:'Not an approved obligation.'});
    data.estimates.push({id:`demo-estimate-${n}`,projectId,customerId,name:`Demo quotation draft ${n}`,category:'Construction services',date:'2026-12-01',validUntil:'2026-12-31',status:'Draft',items:[{key:`demo-estimate-line-${n}`,description:'Example service',quantity:'1',unit:'lot',rate:'10000'}],description:'Fictional preview, not an offer.'});
    data.invoices.push({id:`demo-invoice-${n}`,projectId,customerId,name:`DEMO-INV-${n}`,category:'Material',date:'2026-12-01',dueDate:'2026-12-31',items:[{key:`demo-invoice-line-${n}`,description:'Example material',quantity:'10',unit:'bags',rate:'380'}],description:'Fictional draft, not an issued invoice.'});
    data.expenses.push({id:`demo-expense-${n}`,projectId,category:'Transportation',name:'Demo site transport',amount:'1200',date:'2026-12-05',paidTo:'Demo Vendor',status:'Draft'});
    data.payments.push({id:`demo-payment-${n}`,projectId,customerId,name:`DEMO-PAY-${n}`,amount:'1000',date:'2026-12-05',method:'Other',notes:'Example, not a payment.'});
    data.ledger.push({id:`demo-ledger-${n}`,projectId,customerId,date:'2026-12-05',name:`Demo ledger note ${n}`,notes:'No balance calculated.'});
    [['House image','Concept image','/images/home-hero.jpg'],['Drawing','Illustrative plan','/images/samples/floor-plan.svg'],['Quotation','Draft quotation example','/images/samples/quotation.svg']].forEach(([category,name,sampleImage],j)=>data.documents.push({id:`demo-document-${n}-${j}`,projectId,name:`Demo ${name} ${n}`,category,sampleImage,notes:'Fictional example only; not a project record or offer.'}));
    data.notifications.push({id:`demo-notification-${n}`,name:`Demo site reminder ${n}`,date:'2026-12-15',status:'Unread',notes:'Fictional reminder; not delivered.'});
  }
  return data;
}
