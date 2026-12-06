import { useNavigate } from 'react-router-dom';
import { Popover } from 'radix-ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '@erp/lib/api';
import { ago } from '@erp/lib/format';
import { cn } from '@erp/lib/utils';
import { EmptyState } from '@erp/components/ui/states';

export function NotificationsBell() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications', 'bell'], queryFn: () => api('/notifications?limit=15'), refetchInterval: 60_000 });
  const items = q.data?.data || q.data || [];
  const unread = q.data?.meta?.unread ?? items.filter((n) => !n.readAt).length;
  const markAll = async () => { await api('/notifications/read-all', { method: 'POST' }); qc.invalidateQueries({ queryKey: ['notifications'] }); };
  const open = async (n) => {
    if (!n.readAt) api(`/notifications/${n._id}/read`, { method: 'POST' }).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
    if (n.link) navigate(n.link);
  };
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className="relative grid size-10 place-items-center rounded-[10px] border border-line bg-white text-charcoal hover:bg-canvas" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
          <Bell className="size-[18px]" />
          {unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-primary ring-2 ring-white" aria-hidden />}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-line bg-white shadow-[var(--shadow-pop)] animate-fade-in">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-display font-bold">Notifications</p>
            {unread > 0 && <button type="button" onClick={markAll} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><CheckCheck className="size-3.5" />Mark all read</button>}
          </div>
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {!items.length && <li><EmptyState compact icon={Bell} title="You’re all caught up" description="New enquiries, approvals and alerts will appear here." /></li>}
            {items.map((n) => (
              <li key={n._id}>
                <Popover.Close asChild>
                  <button type="button" onClick={() => open(n)} className={cn('flex w-full gap-3 px-4 py-3 text-left hover:bg-canvas', !n.readAt && 'bg-soft/30')}>
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : n.priority === 'high' ? 'bg-danger' : 'bg-primary')} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{n.title}</span>
                      {n.message && <span className="mt-0.5 block line-clamp-2 text-xs text-muted">{n.message}</span>}
                      <span className="mt-1 block text-[11px] text-muted">{ago(n.createdAt)}</span>
                    </span>
                  </button>
                </Popover.Close>
              </li>
            ))}
          </ul>
          <Popover.Close asChild><button type="button" onClick={() => navigate('/notifications')} className="block w-full border-t border-line py-2.5 text-center text-sm font-semibold text-primary hover:bg-canvas">View all</button></Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
