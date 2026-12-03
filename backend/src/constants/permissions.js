/**
 * Permission catalogue. A permission string is `<module>:<action>`.
 * The Owner role holds the wildcard `*`.
 * Permissions are ALWAYS enforced on the backend (see middleware/auth.js).
 */
export const ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'];

export const MODULES = [
  { key: 'dashboard', label: 'Dashboard', actions: ['view'] },
  { key: 'enquiries', label: 'Enquiries', actions: ['view', 'create', 'edit', 'delete', 'export', 'manage'] },
  { key: 'customers', label: 'Customers', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { key: 'projects', label: 'Projects', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'] },
  { key: 'designs', label: 'House Design & Drawings', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { key: 'documents', label: 'Documents', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { key: 'materials', label: 'Material Catalogue', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { key: 'materialPlans', label: 'Project Material Planning', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { key: 'materialSupplies', label: 'Actual Material Supply', actions: ['view', 'create', 'edit', 'delete', 'export'] },
  { key: 'siteOps', label: 'Site Operations', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { key: 'labour', label: 'Labour & Attendance', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { key: 'estimates', label: 'Estimates & Quotations', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { key: 'expenses', label: 'Expenses', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { key: 'invoices', label: 'Billing & Invoices', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] },
  { key: 'payments', label: 'Payments & Receipts', actions: ['view', 'create', 'edit', 'approve', 'export'] },
  { key: 'ledger', label: 'Customer Ledger', actions: ['view', 'export', 'manage'] },
  { key: 'communications', label: 'Communication', actions: ['view', 'create', 'manage'] },
  { key: 'reports', label: 'Reports & Analytics', actions: ['view', 'export', 'manage'] },
  { key: 'team', label: 'Team Members', actions: ['view', 'create', 'edit', 'manage'] },
  { key: 'roles', label: 'Roles & Permissions', actions: ['view', 'manage'] },
  { key: 'settings', label: 'Settings', actions: ['view', 'manage'] },
  { key: 'auditLogs', label: 'Audit Logs', actions: ['view', 'export'] },
  { key: 'publicContent', label: 'Public Website Content', actions: ['view', 'manage'] },
  { key: 'backups', label: 'Backup & Data Export', actions: ['view', 'manage'] },
];

/** Special permissions not following the module grid. */
export const SPECIAL_PERMISSIONS = [
  { key: 'projects:view_all', label: 'View all projects (not only assigned)' },
  { key: 'reports:financial', label: 'View financial reports' },
  { key: 'reports:profitability', label: 'View profitability (owner-level) reports' },
];

export const ALL_PERMISSIONS = [
  ...MODULES.flatMap((m) => m.actions.map((a) => `${m.key}:${a}`)),
  ...SPECIAL_PERMISSIONS.map((p) => p.key),
];

const grant = (module, actions) => actions.map((a) => `${module}:${a}`);

export const DEFAULT_ROLES = [
  {
    key: 'owner', name: 'Owner / Super Admin', isSystem: true,
    description: 'Unrestricted access to every module, financial data, team and settings.',
    permissions: ['*'],
  },
  {
    key: 'admin', name: 'Admin', isSystem: true,
    description: 'Manages day-to-day operations, team and settings. Cannot change the owner account.',
    permissions: ALL_PERMISSIONS.filter((p) => !['roles:manage', 'backups:manage', 'reports:profitability'].includes(p)),
  },
  {
    key: 'project_manager', name: 'Project Manager', isSystem: true,
    description: 'Manages assigned projects, designs, estimates, material planning, site operations and draft billing.',
    permissions: [
      'dashboard:view', ...grant('enquiries', ['view', 'edit']), ...grant('customers', ['view', 'create', 'edit']),
      ...grant('projects', ['view', 'create', 'edit']), ...grant('designs', ['view', 'create', 'edit', 'approve']),
      ...grant('documents', ['view', 'create', 'edit']), 'materials:view', ...grant('materialPlans', ['view', 'create', 'edit', 'approve']),
      ...grant('materialSupplies', ['view', 'create', 'edit']), ...grant('siteOps', ['view', 'create', 'edit', 'approve']),
      ...grant('labour', ['view', 'create', 'edit', 'approve']), ...grant('estimates', ['view', 'create', 'edit', 'export']),
      ...grant('expenses', ['view', 'create', 'edit']), ...grant('invoices', ['view', 'create', 'edit']), 'payments:view', 'ledger:view',
      ...grant('communications', ['view', 'create']), 'reports:view', 'team:view',
    ],
  },
  {
    key: 'site_supervisor', name: 'Site Supervisor', isSystem: true,
    description: 'Restricted to assigned sites: daily work register, site visits, issues, attendance, supply entries, petty expenses.',
    permissions: [
      'dashboard:view', 'projects:view', 'designs:view', ...grant('documents', ['view', 'create']), 'materials:view', 'materialPlans:view',
      ...grant('materialSupplies', ['view', 'create']), ...grant('siteOps', ['view', 'create', 'edit']),
      ...grant('labour', ['view', 'create', 'edit']), ...grant('expenses', ['view', 'create']),
    ],
  },
  {
    key: 'accountant', name: 'Accountant', isSystem: true,
    description: 'Manages expenses, invoices, payments, receipts, ledger, tax settings and financial reports.',
    permissions: [
      'dashboard:view', 'customers:view', 'customers:edit', 'projects:view', 'projects:view_all', 'materials:view', 'materialSupplies:view',
      'materialPlans:view', 'labour:view', ...grant('estimates', ['view', 'create', 'edit', 'export']),
      ...grant('expenses', ['view', 'create', 'edit', 'approve', 'export']), ...grant('invoices', ['view', 'create', 'edit', 'approve', 'export']),
      ...grant('payments', ['view', 'create', 'edit', 'approve', 'export']), ...grant('ledger', ['view', 'export', 'manage']),
      ...grant('communications', ['view', 'create']), 'reports:view', 'reports:export', 'reports:financial', 'documents:view',
    ],
  },
  {
    key: 'designer', name: 'Designer', isSystem: true,
    description: 'Uploads and revises drawings, floor plans, elevations and renders for assigned projects.',
    permissions: ['dashboard:view', 'projects:view', ...grant('designs', ['view', 'create', 'edit']), ...grant('documents', ['view', 'create'])],
  },
  {
    key: 'material_manager', name: 'Material Manager', isSystem: true,
    description: 'Maintains the material catalogue and rates, project material plans and actual supply records.',
    permissions: [
      'dashboard:view', 'projects:view', 'projects:view_all', ...grant('materials', ['view', 'create', 'edit', 'export']),
      ...grant('materialPlans', ['view', 'create', 'edit', 'export']), ...grant('materialSupplies', ['view', 'create', 'edit', 'export']),
      ...grant('expenses', ['view', 'create']), 'documents:view', 'documents:create',
    ],
  },
  {
    key: 'employee', name: 'Employee', isSystem: true,
    description: 'Read access to assigned projects with the ability to log daily site work.',
    permissions: ['dashboard:view', 'projects:view', 'designs:view', 'documents:view', ...grant('siteOps', ['view', 'create'])],
  },
];

export function hasPermission(user, permission) {
  const perms = user?.permissions || [];
  if (perms.includes('*')) return true;
  return perms.includes(permission);
}
