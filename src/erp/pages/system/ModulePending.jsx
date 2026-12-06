import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Construction } from 'lucide-react';
import { Card } from '@erp/components/ui/primitives';
import { Button } from '@erp/components/ui/button';

/** Shown for ERP screens scheduled in a later build phase. The backend API for them already exists. */
export default function ModulePending({ title }) {
  useEffect(() => { document.title = `${title} · ACW ERP`; }, [title]);
  return (
    <Card className="mx-auto mt-4 max-w-xl px-6 py-14 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-soft text-primary"><Construction className="size-7" /></span>
      <h1 className="mt-4 text-2xl font-extrabold">{title}</h1>
      <p className="mt-2 text-sm text-muted">This screen is being built in the current development phase. Its server API is ready and tested; the interface will appear here in an upcoming update.</p>
      <Button asChild variant="outline" className="mt-6"><Link to="/">Back to dashboard</Link></Button>
    </Card>
  );
}
