import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Home, Lock } from 'lucide-react';
import { Button } from '@erp/components/ui/button';
import { Card } from '@erp/components/ui/primitives';

export function NotFoundPage() {
  useEffect(() => { document.title = 'Not found · ACW ERP'; }, []);
  return (
    <Card className="mx-auto mt-6 max-w-lg px-6 py-14 text-center">
      <p className="font-display text-6xl font-extrabold text-primary/20">404</p>
      <h1 className="mt-2 text-2xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">The page you’re looking for doesn’t exist or has moved.</p>
      <Button asChild className="mt-6"><Link to="/"><Home /> Back to dashboard</Link></Button>
    </Card>
  );
}

export function ForbiddenPage() {
  useEffect(() => { document.title = 'Access denied · ACW ERP'; }, []);
  return (
    <Card className="mx-auto mt-6 max-w-lg px-6 py-14 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-50 text-warning"><Lock className="size-7" /></span>
      <h1 className="mt-4 text-2xl font-extrabold">Access denied</h1>
      <p className="mt-2 text-sm text-muted">Your role doesn’t include permission to open this page. Contact the owner or an admin if you need access.</p>
      <Button asChild variant="outline" className="mt-6"><Link to="/"><Home /> Back to dashboard</Link></Button>
    </Card>
  );
}
