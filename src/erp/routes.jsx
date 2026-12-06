import { lazy } from 'react';

const EnquiriesList = lazy(() => import('@erp/features/enquiries/EnquiriesList'));
const EnquiryDetail = lazy(() => import('@erp/features/enquiries/EnquiryDetail'));
const CustomersList = lazy(() => import('@erp/features/customers/CustomersList'));
const CustomerDetail = lazy(() => import('@erp/features/customers/CustomerDetail'));
const ProjectsList = lazy(() => import('@erp/features/projects/ProjectsList'));
const ProjectDetail = lazy(() => import('@erp/features/projects/ProjectDetail'));
const ProjectForm = lazy(() => import('@erp/features/projects/ProjectForm'));
const DesignsList = lazy(() => import('@erp/features/designs/DesignsList'));
const DesignDetail = lazy(() => import('@erp/features/designs/DesignDetail'));
const ProjectDesignWorkspace = lazy(() => import('@erp/features/designs/ProjectDesignWorkspace'));
const MaterialsHub = lazy(() => import('@erp/features/materials/MaterialsHub'));
const ProjectMaterialPlan = lazy(() => import('@erp/features/materials/ProjectMaterialPlan'));

/**
 * ERP route table. `perms`: any-of permissions required (re-checked by the API).
 * `element`: implemented screen. `pending`: screen scheduled for a later phase (honest placeholder).
 */
export const ROUTES = [
  { path: 'notifications', crumb: 'Notifications', perms: [], pending: 'Notifications' },
  { path: 'enquiries', crumb: 'Enquiries', perms: ['enquiries:view'], children: [
    { index: true, element: <EnquiriesList /> },
    { path: ':id', crumb: 'Enquiry', element: <EnquiryDetail /> },
  ] },
  { path: 'customers', crumb: 'Customers', perms: ['customers:view'], children: [
    { index: true, element: <CustomersList /> },
    { path: ':id', crumb: 'Customer', element: <CustomerDetail /> },
  ] },
  { path: 'projects', crumb: 'Projects', perms: ['projects:view'], children: [
    { index: true, element: <ProjectsList /> },
    { path: 'new', crumb: 'New project', perms: ['projects:create'], element: <ProjectForm /> },
    { path: ':id/edit', crumb: 'Edit', perms: ['projects:edit'], element: <ProjectForm /> },
    { path: ':id/:tab?', crumb: 'Project', element: <ProjectDetail /> },
  ] },
  { path: 'designs', crumb: 'House Design & Plans', perms: ['designs:view'], children: [
    { index: true, element: <DesignsList /> },
    { path: 'project/:projectId', crumb: 'Workspace', element: <ProjectDesignWorkspace /> },
    { path: ':id', crumb: 'Drawing', element: <DesignDetail /> },
  ] },
  { path: 'materials', crumb: 'Materials', perms: ['materials:view', 'materialPlans:view', 'materialSupplies:view'], children: [
    { index: true, element: <MaterialsHub /> },
    { path: 'plans/:projectId', crumb: 'Material plan', perms: ['materialPlans:view'], element: <ProjectMaterialPlan /> },
  ] },
  { path: 'site', crumb: 'Site Management', perms: ['siteOps:view', 'labour:view'], pending: 'Site Management' },
  { path: 'estimates', crumb: 'Estimates', perms: ['estimates:view'], pending: 'Estimates & Quotations' },
  { path: 'invoices', crumb: 'Billing & Invoices', perms: ['invoices:view'], pending: 'Billing & Invoices' },
  { path: 'payments', crumb: 'Payments & Ledger', perms: ['payments:view', 'ledger:view'], pending: 'Payments & Ledger' },
  { path: 'expenses', crumb: 'Expenses', perms: ['expenses:view'], pending: 'Expenses' },
  { path: 'communication', crumb: 'Communication', perms: ['communications:view'], pending: 'Communication' },
  { path: 'documents', crumb: 'Document Centre', perms: ['documents:view'], pending: 'Document Centre' },
  { path: 'reports', crumb: 'Reports', perms: ['reports:view', 'reports:financial'], pending: 'Reports' },
  { path: 'team', crumb: 'Team & Permissions', perms: ['team:view', 'roles:view'], pending: 'Team & Permissions' },
  { path: 'audit-logs', crumb: 'Audit Logs', perms: ['auditLogs:view'], pending: 'Audit Logs' },
  { path: 'backups', crumb: 'Backup & Export', perms: ['backups:view'], pending: 'Backup & Export' },
  { path: 'settings', crumb: 'Settings', perms: [], pending: 'Settings' },
].map((r) => (r.pending ? { ...r, pending: undefined, children: [{ index: true, pending: r.pending }, { path: '*', pending: r.pending }] } : r));
