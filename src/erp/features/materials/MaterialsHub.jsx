import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@erp/auth/AuthProvider';
import { PageHeader, PillTabs } from '@erp/components/ui/page';
import CatalogueTab from './CatalogueTab';
import PlansTab from './PlansTab';
import SuppliesTab from './SuppliesTab';
import SuppliersTab from './SuppliersTab';

const TABS = [
  { id: 'catalogue', label: 'Catalogue & rates', perm: 'materials:view', el: CatalogueTab },
  { id: 'plans', label: 'Project plans', perm: 'materialPlans:view', el: PlansTab },
  { id: 'supply', label: 'Actual supply', perm: 'materialSupplies:view', el: SuppliesTab },
  { id: 'suppliers', label: 'Suppliers', perm: ['materials:view', 'materialSupplies:view'], el: SuppliersTab },
];

/**
 * Materials = catalogue + per-project planning + actual site supply.
 * Deliberately not inventory: no stock, warehouse, reorder or valuation.
 */
export default function MaterialsHub() {
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tabs = TABS.filter((t) => (Array.isArray(t.perm) ? t.perm.some((p) => can(p)) : can(t.perm)));
  const active = tabs.find((t) => t.id === sp.get('tab')) || tabs[0];
  useEffect(() => { document.title = `Materials · ${active?.label || ''} · ACW ERP`; }, [active]);
  const Tab = active?.el;
  return (
    <>
      <PageHeader title="Materials" description="Catalogue rates, project material plans and what was actually supplied to each site. Remaining = planned − supplied." />
      <PillTabs className="mb-4" label="Materials section" value={active?.id} onChange={(id) => setSp(id === tabs[0].id ? {} : { tab: id }, { replace: true })} tabs={tabs.map(({ id, label }) => ({ id, label }))} />
      {Tab && <Tab />}
    </>
  );
}
