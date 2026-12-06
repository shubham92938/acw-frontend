import { BarChart3, Building2, ClipboardList, FileText, FolderOpen, HardHat, Inbox, LayoutDashboard, MessageSquare, Package, PencilRuler, Receipt, Settings, Users, UsersRound, Wallet, DatabaseBackup, ScrollText, Calculator } from 'lucide-react';

/** Sidebar navigation; items are shown only when the user holds one of `perms`. */
export const NAV_GROUPS = [
  { label: null, items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, perms: ['dashboard:view'], end: true },
  ] },
  { label: 'Sales', items: [
    { to: '/enquiries', label: 'Enquiries', icon: Inbox, perms: ['enquiries:view'], badge: 'enquiries' },
    { to: '/customers', label: 'Customers', icon: Users, perms: ['customers:view'] },
    { to: '/estimates', label: 'Estimates', icon: Calculator, perms: ['estimates:view'] },
  ] },
  { label: 'Delivery', items: [
    { to: '/projects', label: 'Projects', icon: Building2, perms: ['projects:view'] },
    { to: '/designs', label: 'House Design & Plans', icon: PencilRuler, perms: ['designs:view'] },
    { to: '/materials', label: 'Materials', icon: Package, perms: ['materials:view', 'materialPlans:view', 'materialSupplies:view'] },
    { to: '/site', label: 'Site Management', icon: HardHat, perms: ['siteOps:view', 'labour:view'] },
  ] },
  { label: 'Finance', items: [
    { to: '/invoices', label: 'Billing & Invoices', icon: FileText, perms: ['invoices:view'] },
    { to: '/payments', label: 'Payments & Ledger', icon: Wallet, perms: ['payments:view', 'ledger:view'] },
    { to: '/expenses', label: 'Expenses', icon: Receipt, perms: ['expenses:view'] },
  ] },
  { label: 'Workspace', items: [
    { to: '/communication', label: 'Communication', icon: MessageSquare, perms: ['communications:view'] },
    { to: '/documents', label: 'Document Centre', icon: FolderOpen, perms: ['documents:view'] },
    { to: '/reports', label: 'Reports', icon: BarChart3, perms: ['reports:view', 'reports:financial'] },
    { to: '/team', label: 'Team & Permissions', icon: UsersRound, perms: ['team:view', 'roles:view'] },
    { to: '/audit-logs', label: 'Audit Logs', icon: ScrollText, perms: ['auditLogs:view'] },
    { to: '/backups', label: 'Backup & Export', icon: DatabaseBackup, perms: ['backups:view'] },
    { to: '/settings', label: 'Settings', icon: Settings, perms: [] },
  ] },
];

/** Mobile bottom navigation (4 primary + menu). */
export const MOBILE_NAV = [
  { to: '/', label: 'Home', icon: LayoutDashboard, perms: ['dashboard:view'], end: true },
  { to: '/projects', label: 'Projects', icon: Building2, perms: ['projects:view'] },
  { to: '/site', label: 'Site', icon: ClipboardList, perms: ['siteOps:view', 'labour:view'] },
  { to: '/invoices', label: 'Billing', icon: FileText, perms: ['invoices:view'] },
];

export const filterNav = (items, can) => items.filter((i) => !i.perms.length || can(...i.perms));
