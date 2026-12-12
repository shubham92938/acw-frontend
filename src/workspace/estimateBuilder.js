export const estimateCategories = ['Materials','Labour','Architectural design','Structural design','Construction services','Additional work','Other'];
export function validateEstimateDraft(draft, records) {
  if (!String(draft.name || '').trim()) return 'Enter an estimate title.';
  const project = (records.projects || []).find(item => item.id === draft.projectId);
  if (!project || !(records.customers || []).some(item => item.id === project.customerId) || draft.customerId !== project.customerId) return 'Choose a project with an available, matching customer.';
  if (!estimateCategories.includes(draft.category)) return 'Choose an estimate category.';
  if (draft.date && draft.validUntil && draft.date > draft.validUntil) return 'The validity date must be on or after the issue date.';
  if (!draft.items?.length) return 'Add at least one line item.';
  for (const [index,item] of draft.items.entries()) {
    const prefix=`Line ${index+1}`;
    if (!String(item.description || '').trim() || !String(item.unit || '').trim()) return `${prefix}: enter a description and unit.`;
    const quantity = Number(item.quantity), rate = Number(item.rate);
    if (item.quantity === '' || item.quantity == null || !Number.isFinite(quantity) || quantity <= 0) return `${prefix}: quantity must be greater than zero.`;
    if (item.rate === '' || item.rate == null || !Number.isFinite(rate) || rate < 0) return `${prefix}: enter a non-negative rate.`;
    for (const key of ['discount','tax']) {
      const value = item[key];
      if (value !== '' && value != null && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100)) return `${prefix}: ${key} must be between 0 and 100 percent.`;
    }
  }
  return '';
}
export function snapshotPlan(plan, material, key) {
  return { key, sourcePlanId:plan.id, materialId:plan.materialId, description:material.name, unit:material.unit, quantity:plan.quantity ?? '', rate:plan.rate ?? '', discount:'', tax:'' };
}
export function snapshotCatalogue(material, key) {
  return { key, materialId:material.id, description:material.name, unit:material.unit, quantity:'', rate:material.rate ?? '', discount:'', tax:'' };
}
