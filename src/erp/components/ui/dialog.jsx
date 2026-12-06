import { Dialog as D, AlertDialog as AD } from 'radix-ui';
import { X, AlertTriangle } from 'lucide-react';
import { Button } from './button';
import { cn } from '@erp/lib/utils';

export function Modal({ open, onOpenChange, title, description, children, footer, size = 'md', className }) {
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-charcoal/45 animate-fade-in" />
        <D.Content className={cn('fixed left-1/2 top-1/2 z-50 flex max-h-[92dvh] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-white shadow-[var(--shadow-pop)] animate-pop-in focus:outline-none', w, className)}>
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <D.Title className="font-display text-lg font-bold">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas" aria-label="Close"><X className="size-4" /></D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function Drawer({ open, onOpenChange, title, description, children, footer, side = 'right', className }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-charcoal/40 animate-fade-in" />
        <D.Content className={cn('fixed inset-y-0 z-50 flex w-full max-w-lg flex-col bg-white shadow-[var(--shadow-pop)] focus:outline-none', side === 'right' ? 'right-0' : 'left-0', className)}>
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <D.Title className="font-display text-lg font-bold">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="grid size-8 place-items-center rounded-lg text-muted hover:bg-canvas" aria-label="Close"><X className="size-4" /></D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Red confirmation dialog for destructive or irreversible actions. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Confirm', tone = 'danger', onConfirm, loading, children }) {
  return (
    <AD.Root open={open} onOpenChange={onOpenChange}>
      <AD.Portal>
        <AD.Overlay className="fixed inset-0 z-50 bg-charcoal/45 animate-fade-in" />
        <AD.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-[var(--shadow-pop)] animate-pop-in">
          <div className="flex gap-4">
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', tone === 'danger' ? 'bg-red-50 text-danger' : 'bg-soft text-primary')}><AlertTriangle className="size-5" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <AD.Title className="font-display text-lg font-bold">{title}</AD.Title>
              <AD.Description className="mt-1 text-sm text-muted">{description}</AD.Description>
              {children && <div className="mt-4">{children}</div>}
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <AD.Cancel asChild><Button variant="outline">Cancel</Button></AD.Cancel>
            <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} onClick={(e) => { e.preventDefault(); onConfirm?.(); }}>{confirmLabel}</Button>
          </div>
        </AD.Content>
      </AD.Portal>
    </AD.Root>
  );
}
