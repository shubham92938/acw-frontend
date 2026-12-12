// Customer-scoped preview helpers; these are UI filters, not authorization controls.
export function customerProjects(records, customerId) {
  return (records.projects || []).filter(project => project.customerId === customerId);
}
export function customerProjectData(records, customerId, projectId) {
  const project = customerProjects(records, customerId).find(item => item.id === projectId);
  if (!project) return null;
  const byProject = key => (records[key] || []).filter(item => item.projectId === project.id);
  const byCustomerAndProject = key => byProject(key).filter(item => item.customerId === customerId);
  return {
    project, stages: byProject('stages'), designs: byProject('designs'), plans: byProject('materialPlans'), supplies: byProject('materialSupplies'),
    dailyWork: byProject('dailyWork'), visits: byProject('siteVisits'), issues: byProject('issues'), delays: byProject('delays'), changes: byProject('changes'),
    tasks: byProject('tasks'), handovers: byProject('handovers'), documents: byProject('documents'), expenses: byProject('expenses'),
    estimates: byCustomerAndProject('estimates'), invoices: byCustomerAndProject('invoices'), payments: byCustomerAndProject('payments'),
  };
}
export function formatQuantity(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-IN', { maximumFractionDigits: 3 }) : '—';
}
export function materialName(records, materialId) {
  return (records.materials || []).find(material => material.id === materialId)?.name || 'Unavailable material';
}
export function netProjectSupply(data, materialId) {
  return data.supplies.filter(item => item.materialId === materialId).reduce((total, item) => total + (item.kind === 'Return' ? -1 : 1) * Number(item.quantity || 0), 0);
}
export function normalizeWhatsAppNumber(value) {
  const compact = String(value || '').replace(/[\s()-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact.slice(1) : '';
}
export function buildWorkReport({ records, customer, projectId, sections, note = '' }) {
  if (!customer) return '';
  const data = customerProjectData(records, customer.id, projectId);
  if (!data) return '';
  const lines = ['ACW — Ajay Construction Works', 'PREVIEW ONLY — fictional or temporary data; not an official work report.', `Customer: ${customer.name}`, `Project: ${data.project.name}`, `Project status: ${data.project.status || 'Not specified'}`];
  if (sections.stages) {
    lines.push('', 'Construction stages:');
    if (!data.stages.length) lines.push('No stage updates in this preview.');
    data.stages.forEach(stage => lines.push(`• ${stage.name}: ${stage.progress === undefined || stage.progress === '' ? 'progress not specified' : `${stage.progress}%`} (${stage.status || 'status not specified'})`));
  }
  if (sections.work) {
    lines.push('', 'Daily work:');
    if (!data.dailyWork.length) lines.push('No daily work entries in this preview.');
    data.dailyWork.forEach(work => lines.push(`• ${work.date || 'Date not specified'}: ${work.name}`));
  }
  if (sections.materials) {
    lines.push('', 'Material planning and supply:');
    if (!data.plans.length) lines.push('No material plans in this preview.');
    data.plans.forEach(plan => {
      const unit = (records.materials || []).find(item => item.id === plan.materialId)?.unit || '';
      const supplied = netProjectSupply(data, plan.materialId);
      lines.push(`• ${materialName(records, plan.materialId)}: planned ${formatQuantity(plan.quantity)} ${unit}, net supplied ${formatQuantity(supplied)} ${unit}, remaining ${formatQuantity(Number(plan.quantity) - supplied)} ${unit}`.trim());
    });
  }
  if (sections.issues) {
    lines.push('', 'Site issues:');
    if (!data.issues.length) lines.push('No site issues in this preview.');
    data.issues.forEach(issue => lines.push(`• ${issue.name}: ${issue.status || 'status not specified'}`));
  }
  if (sections.charges) {
    lines.push('', 'UNVERIFIED draft charge details — not an invoice or amount due:');
    const drafts = [...data.estimates.map(item => ({...item, kind:'Quotation'})), ...data.invoices.map(item => ({...item, kind:'Invoice draft'}))];
    if (!drafts.length) lines.push('No draft line items in this preview.');
    drafts.forEach(draft => {
      lines.push(`• ${draft.kind}: ${draft.name}`);
      if (!draft.items?.length) lines.push('  No line items available.');
      (draft.items || []).forEach(item => lines.push(`  - ${item.description}: ${item.quantity} ${item.unit} at ₹${item.rate} per ${item.unit} (discount ${item.discount || '0'}%, tax ${item.tax || '0'}%)`));
    });
    lines.push('No totals or balances are calculated in this preview.');
  }
  if (note.trim()) lines.push('', 'Additional note:', note.trim());
  lines.push('', 'Prepared in the ACW frontend preview; not automatically sent.');
  return lines.join('\n');
}
