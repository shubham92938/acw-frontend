import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DropdownMenu, Dialog } from 'radix-ui';
import { Building2, Calculator, ClipboardPlus, FileText, Globe, LogOut, Menu, Plus, Receipt, Search, Settings, ShieldCheck, UserPlus, Wallet, X } from 'lucide-react';
import { Breadcrumbs } from './Breadcrumbs';
import { NotificationsBell } from './Notifications';
import { CommandPalette, useCommandPalette } from './CommandPalette';
import { NavList } from './Sidebar';
import { Logo } from './Logo';
import { Avatar, Kbd } from '@erp/components/ui/primitives';
import { Button } from '@erp/components/ui/button';
import { useAuth } from '@erp/auth/AuthProvider';

const QUICK = [
  { label: 'New customer', to: '/customers/new', icon: UserPlus, perm: 'customers:create' },
  { label: 'New project', to: '/projects/new', icon: Building2, perm: 'projects:create' },
  { label: 'Daily site report', to: '/site/reports/new', icon: ClipboardPlus, perm: 'siteOps:create' },
  { label: 'New estimate', to: '/estimates/new', icon: Calculator, perm: 'estimates:create' },
  { label: 'New invoice', to: '/invoices/new', icon: FileText, perm: 'invoices:create' },
  { label: 'Record payment', to: '/payments/new', icon: Wallet, perm: 'payments:create' },
  { label: 'Add expense', to: '/expenses/new', icon: Receipt, perm: 'expenses:create' },
];

const menuItem = 'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-canvas';

export function Topbar() {
  const { user, can, logout } = useAuth();
  const navigate = useNavigate();
  const [cmdOpen, setCmdOpen] = useCommandPalette();
  const [drawer, setDrawer] = useState(false);
  const quick = QUICK.filter((q) => can(q.perm));

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Trigger asChild><button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-canvas lg:hidden" aria-label="Open navigation"><Menu className="size-5" /></button></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-charcoal/40 animate-fade-in" />
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-[86%] max-w-xs flex-col bg-white shadow-[var(--shadow-pop)] animate-slide-in focus:outline-none">
              <div className="flex h-16 items-center justify-between border-b border-line px-4">
                <Logo />
                <Dialog.Close className="grid size-9 place-items-center rounded-lg hover:bg-canvas" aria-label="Close navigation"><X className="size-5" /></Dialog.Close>
              </div>
              <Dialog.Title className="sr-only">Navigation</Dialog.Title>
              <Dialog.Description className="sr-only">ERP modules</Dialog.Description>
              <div className="flex-1 overflow-y-auto p-3"><NavList onNavigate={() => setDrawer(false)} /></div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <div className="hidden min-w-0 flex-1 md:block"><Breadcrumbs /></div>
        <div className="min-w-0 flex-1 md:hidden"><Logo /></div>

        <button type="button" onClick={() => setCmdOpen(true)} className="hidden h-10 w-64 items-center gap-2 rounded-[10px] border border-line bg-canvas/70 px-3 text-sm text-muted hover:bg-canvas xl:flex">
          <Search className="size-4" aria-hidden /><span className="flex-1 truncate text-left">Search projects, customers…</span><Kbd>⌘K</Kbd>
        </button>
        <button type="button" onClick={() => setCmdOpen(true)} className="grid size-10 place-items-center rounded-[10px] border border-line bg-white hover:bg-canvas xl:hidden" aria-label="Search"><Search className="size-[18px]" /></button>
        <NotificationsBell />

        {quick.length > 0 && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild><Button size="md" className="max-sm:size-10 max-sm:px-0" aria-label="Quick actions"><Plus /><span className="hidden sm:inline">Quick Actions</span></Button></DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-56 rounded-xl border border-line bg-white p-1.5 shadow-[var(--shadow-pop)] animate-fade-in">
                <DropdownMenu.Label className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">Create</DropdownMenu.Label>
                {quick.map((q) => <DropdownMenu.Item key={q.to} className={menuItem} onSelect={() => navigate(q.to)}><q.icon className="size-4 text-primary" aria-hidden />{q.label}</DropdownMenu.Item>)}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="flex items-center gap-2.5 rounded-xl p-1 pr-1 hover:bg-canvas sm:pr-2.5" aria-label="Account menu">
              <Avatar name={user?.name} />
              <span className="hidden text-left leading-tight 2xl:block"><span className="block max-w-36 truncate text-sm font-semibold">{user?.name}</span><span className="block max-w-36 truncate text-xs text-muted">{user?.role?.name}</span></span>
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-60 rounded-xl border border-line bg-white p-1.5 shadow-[var(--shadow-pop)] animate-fade-in">
              <div className="px-2.5 py-2"><p className="truncate text-sm font-semibold">{user?.name}</p><p className="truncate text-xs text-muted">{user?.email}</p></div>
              <DropdownMenu.Separator className="my-1 h-px bg-line" />
              <DropdownMenu.Item className={menuItem} onSelect={() => navigate('/settings/profile')}><Settings className="size-4 text-muted" />Profile & settings</DropdownMenu.Item>
              <DropdownMenu.Item className={menuItem} onSelect={() => navigate('/settings/security')}><ShieldCheck className="size-4 text-muted" />Security & sessions</DropdownMenu.Item>
              <DropdownMenu.Item className={menuItem} onSelect={() => window.open('/', '_blank', 'noopener')}><Globe className="size-4 text-muted" />View public website</DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-line" />
              <DropdownMenu.Item className={`${menuItem} text-danger`} onSelect={async () => { await logout(); navigate('/login', { replace: true }); }}><LogOut className="size-4" />Sign out</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
      <div className="border-t border-line px-4 py-2 md:hidden"><Breadcrumbs /></div>
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </header>
  );
}
