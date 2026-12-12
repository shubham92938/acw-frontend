// Entirely fictional, in-memory examples for the interface preview. Never production records.
export function createSampleRecords() {
  return {
    enquiries: [
      { id:'sample-enquiry-1', name:'Sample Enquiry A', phone:'0000000000', source:'Example website', status:'New', description:'Illustrative enquiry for a residential home.' },
      { id:'sample-enquiry-2', name:'Sample Enquiry B', phone:'0000000000', source:'Example referral', status:'Contacted', description:'Illustrative enquiry for an elevation design.' }
    ],
    customers: [
      { id:'sample-customer-1', name:'Sample Customer A', phone:'0000000000', email:'customer-a@example.invalid', city:'Example City', status:'Active', notes:'Fictional customer for preview only.' },
      { id:'sample-customer-2', name:'Sample Customer B', phone:'0000000000', email:'customer-b@example.invalid', city:'Example City', status:'Prospect', notes:'Fictional customer for preview only.' }
    ],
    projects: [
      { id:'sample-project-1', name:'Sample Courtyard Home', customerId:'sample-customer-1', type:'Residential', location:'Example City', startDate:'2026-04-01', completionDate:'2027-03-31', status:'In Progress', description:'Illustrative home project, not an actual ACW project.' },
      { id:'sample-project-2', name:'Sample Terrace House', customerId:'sample-customer-2', type:'Residential', location:'Example City', startDate:'2026-10-01', completionDate:'2027-09-30', status:'Design', description:'Illustrative design-stage project.' }
    ],
    stages: [
      { id:'sample-stage-1', projectId:'sample-project-1', name:'Foundation', assignee:'Sample Supervisor', plannedStart:'2026-04-01', plannedDate:'2026-05-15', progress:'100', status:'Completed' },
      { id:'sample-stage-2', projectId:'sample-project-1', name:'RCC structure', assignee:'Sample Supervisor', plannedStart:'2026-06-01', plannedDate:'2026-08-30', progress:'65', status:'In Progress' },
      { id:'sample-stage-3', projectId:'sample-project-2', name:'Design review', assignee:'Sample Designer', plannedDate:'2026-12-20', progress:'40', status:'In Progress' }
    ],
    tasks: [{ id:'sample-task-1', projectId:'sample-project-1', name:'Review site measurements', assignee:'Sample Supervisor', dueDate:'2026-12-20', status:'Open' }],
    handovers: [{ id:'sample-handover-1', projectId:'sample-project-1', date:'2027-03-31', status:'Preparing', checklist:'Sample checklist: final inspection and documentation.' }],
    designs: [
      { id:'sample-design-1', projectId:'sample-project-1', name:'Ground floor plan', floor:'Ground floor', category:'Architectural', version:'1.0', status:'Approved', sampleImage:'/images/samples/floor-plan.svg', notes:'Fictional illustration, not a construction drawing.', history:[{ status:'Approved', note:'Sample review only', date:'2026-09-01T09:00:00.000Z' }] },
      { id:'sample-design-2', projectId:'sample-project-2', name:'Front elevation', floor:'Elevation', category:'Elevation', version:'1.0', status:'Under Review', notes:'Illustrative drawing record; no file attached.' }
    ],
    designApprovals: [{ id:'sample-approval-1', projectId:'sample-project-1', designId:'sample-design-1', reviewer:'Sample Reviewer', method:'Meeting', date:'2026-09-01', status:'Approved', decision:'Example review only.' }],
    materials: [
      { id:'sample-material-1', sampleImage:'/images/materials/cement.jpg', name:'Cement', category:'Binder', brand:'Example brand', unit:'Bags', rate:'380', status:'Active', notes:'Illustrative rate, not a public price.' },
      { id:'sample-material-2', sampleImage:'/images/materials/steel.jpg', name:'Steel', category:'Reinforcement', brand:'Example brand', unit:'kg', rate:'65', status:'Active', notes:'Illustrative rate, not a public price.' },
      { id:'sample-material-3', sampleImage:'/images/materials/bricks.jpg', name:'Bricks', category:'Masonry', brand:'Example brand', unit:'Pieces', rate:'8', status:'Active' }
    ],
    materialPlans: [
      { id:'sample-plan-1', projectId:'sample-project-1', materialId:'sample-material-1', quantity:'500', rate:'380' },
      { id:'sample-plan-2', projectId:'sample-project-1', materialId:'sample-material-2', quantity:'2000', rate:'65' }
    ],
    materialSupplies: [
      { id:'sample-supply-1', projectId:'sample-project-1', materialId:'sample-material-1', kind:'Delivery', quantity:'340', date:'2026-08-10', supplier:'Sample Supplier', rate:'380' },
      { id:'sample-supply-2', projectId:'sample-project-1', materialId:'sample-material-1', kind:'Return', quantity:'20', date:'2026-08-12', supplier:'Sample Supplier', rate:'380' },
      { id:'sample-supply-3', projectId:'sample-project-1', materialId:'sample-material-2', kind:'Delivery', quantity:'800', date:'2026-08-11', supplier:'Sample Supplier', rate:'65' }
    ],
    dailyWork: [{ id:'sample-work-1', projectId:'sample-project-1', date:'2026-12-08', name:'RCC formwork inspection', supervisor:'Sample Supervisor', category:'Concrete & RCC', labourCount:'8', workHours:'7', materialsUsed:'Example reinforcement and formwork materials', deliveries:'Illustrative delivery noted', observations:'Example inspection observation', nextPlan:'Continue formwork review', notes:'Illustrative work entry.' }],
    siteVisits: [{ id:'sample-visit-1', projectId:'sample-project-1', date:'2026-12-15', name:'Progress review', visitor:'Sample Visitor', observations:'Example site visit.' }],
    issues: [{ id:'sample-issue-1', projectId:'sample-project-1', name:'Review opening dimensions', priority:'Medium', assignee:'Sample Supervisor', dueDate:'2026-12-16', status:'Open', description:'Illustrative issue only.' }],
    delays: [{ id:'sample-delay-1', projectId:'sample-project-1', name:'Example delivery delay', reason:'Illustrative scheduling change', revisedDate:'2026-12-18', impact:'Example record only.' }],
    changes: [{ id:'sample-change-1', projectId:'sample-project-1', name:'Additional outdoor area', status:'Requested', description:'Illustrative request; not an approved obligation.' }],
    workers: [{ id:'sample-worker-1', name:'Sample Worker A', category:'Mason', contractor:'Sample Contractor', phone:'0000000000', status:'Active' }, { id:'sample-worker-2', name:'Sample Worker B', category:'Carpenter', contractor:'Sample Contractor', phone:'0000000000', status:'Active' }],
    attendance: [{ id:'sample-attendance-1', projectId:'sample-project-1', workerId:'sample-worker-1', date:'2026-12-08', status:'Present', overtime:'0' }, { id:'sample-attendance-2', projectId:'sample-project-1', workerId:'sample-worker-2', date:'2026-12-08', status:'Half Day', overtime:'0' }],
    estimates: [{ id:'sample-estimate-1', name:'Sample construction quotation', customerId:'sample-customer-1', projectId:'sample-project-1', date:'2026-04-01', validUntil:'2026-04-30', category:'Construction services', status:'Draft', items:[{ key:'sample-item-1', description:'Illustrative construction service', quantity:'1', unit:'lot', rate:'10000' }], description:'Example draft; not an actual quotation.' }],
    expenses: [{ id:'sample-expense-1', projectId:'sample-project-1', category:'Transportation', name:'Sample transport expense', amount:'2500', date:'2026-12-08', paidTo:'Sample Vendor', status:'Draft' }],
    invoices: [{ id:'sample-invoice-1', name:'SAMPLE-INV-001', customerId:'sample-customer-1', projectId:'sample-project-1', category:'Material', date:'2026-12-01', dueDate:'2026-12-31', items:[{ key:'sample-item-2', description:'Illustrative material', quantity:'10', unit:'bags', rate:'380' }], description:'Example draft; not an issued invoice.' }],
    payments: [{ id:'sample-payment-1', customerId:'sample-customer-1', projectId:'sample-project-1', name:'SAMPLE-PAY-001', amount:'5000', date:'2026-12-05', method:'UPI', notes:'Illustrative entry; not an actual payment.' }],
    ledger: [{ id:'sample-ledger-1', customerId:'sample-customer-1', projectId:'sample-project-1', date:'2026-12-05', name:'Sample ledger note', notes:'No balance is calculated in this preview.' }],
    communications: [{ id:'sample-communication-1', customerId:'sample-customer-1', date:'2026-12-08', channel:'Call', name:'Sample project update', message:'Illustrative conversation; no message was sent.' }],
    team: [{ id:'sample-team-1', name:'Sample Team Member', email:'team@example.invalid', role:'Project Manager', status:'Active' }],
    reports: [{ id:'sample-report-1', name:'Sample project review', type:'Project progress', from:'2026-12-01', to:'2026-12-31' }],
    documents: [
      { id:'sample-document-1', projectId:'sample-project-1', name:'Sample project document', category:'Other', notes:'Illustrative metadata only; no file attached.' },
      { id:'sample-house-image-1', projectId:'sample-project-1', name:'Courtyard home concept', category:'House image', sampleImage:'/images/home-hero.jpg', notes:'AI-generated concept, not an ACW project.' },
      { id:'sample-drawing-file-1', projectId:'sample-project-1', name:'Illustrative floor plan', category:'Drawing', sampleImage:'/images/samples/floor-plan.svg', notes:'Fictional diagram, not a construction drawing.' },
      { id:'sample-quotation-file-1', projectId:'sample-project-1', name:'Sample quotation preview', category:'Quotation', sampleImage:'/images/samples/quotation.svg', notes:'Fictional example; not an offer or verified charge.' },
      { id:'sample-house-image-2', projectId:'sample-project-2', name:'Terrace home concept', category:'House image', sampleImage:'/images/hero.jpg', notes:'AI-generated concept, not an ACW project.' }
    ],
    notifications: [{ id:'sample-notification-1', name:'Sample site visit reminder', date:'2026-12-15', status:'Unread', notes:'Illustrative reminder; no notification was delivered.' }],
    settings: [{ id:'sample-setting-1', name:'Currency', value:'INR', notes:'Sample preview setting only.' }]
  };
}
