import { Link } from 'react-router-dom';
import { AlertCircle, FileQuestion, Inbox, Lock, RefreshCw } from 'lucide-react';
import { Button } from './button';
import { Card, Skeleton } from './primitives';
import { cn } from '@erp/lib/utils';

export function EmptyState({ icon: Icon = Inbox, title, description, action, className, compact }) {
  return (
    <div className={cn('flex flex-col items-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      <span className="grid size-12 place-items-center rounded-2xl bg-soft text-primary"><Icon className="size-6" aria-hidden /></span>
      <h3 className="mt-4 text-base font-bold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }) {
  if (error?.status === 403) return <ForbiddenState className={className} message={error.message} />;
  if (error?.status === 404) return <NotFoundState className={className} message={error.message} />;
  return (
    <div role="alert" className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <span className="grid size-12 place-items-center rounded-2xl bg-red-50 text-danger"><AlertCircle className="size-6" aria-hidden /></span>
      <h3 className="mt-4 font-bold">Something went wrong</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{error?.message || 'Please try again.'}</p>
      {onRetry && <Button variant="outline" size="sm" className="mt-5" onClick={() => onRetry()}><RefreshCw /> Try again</Button>}
    </div>
  );
}

export function ForbiddenState({ message, className }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      <span className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-warning"><Lock className="size-6" aria-hidden /></span>
      <h3 className="mt-4 font-bold">You don’t have access</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{message && message !== 'Forbidden' ? message : 'Your role does not include permission for this. Ask the owner or an admin if you need access.'}</p>
      <Button asChild variant="outline" size="sm" className="mt-5"><Link to="/">Go to dashboard</Link></Button>
    </div>
  );
}

export function NotFoundState({ message, className, backTo = '/', backLabel = 'Go to dashboard' }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      <span className="grid size-12 place-items-center rounded-2xl bg-canvas text-muted"><FileQuestion className="size-6" aria-hidden /></span>
      <h3 className="mt-4 font-bold">Not found</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{message || 'This record does not exist or was removed.'}</p>
      <Button asChild variant="outline" size="sm" className="mt-5"><Link to={backTo}>{backLabel}</Link></Button>
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      <Skeleton className="h-80" />
    </div>
  );
}

/** Renders loading / error / content for a TanStack Query result. */
export function QueryState({ query, children, loader, empty, isEmpty }) {
  if (query.isPending) return loader || <Card className="p-5"><div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div></Card>;
  if (query.isError) return <Card><ErrorState error={query.error} onRetry={query.refetch} /></Card>;
  if (isEmpty?.(query.data)) return empty;
  return children(query.data);
}
