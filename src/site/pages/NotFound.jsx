import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { usePageTitle } from '@site/components/layout/Layout';
import { Button } from '@site/components/ui/button';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <section className="container-acw grid min-h-[60vh] place-items-center py-20 text-center">
      <div>
        <p className="font-display text-7xl font-extrabold text-primary/20">404</p>
        <h1 className="mt-2 text-3xl font-extrabold">This page doesn’t exist</h1>
        <p className="mx-auto mt-3 max-w-md text-muted">The link may be broken or the page may have moved.</p>
        <div className="mt-7 flex justify-center gap-3">
          <Button asChild><Link to="/"><Home /> Back to home</Link></Button>
          <Button asChild variant="outline"><Link to="/contact">Contact us</Link></Button>
        </div>
      </div>
    </section>
  );
}
