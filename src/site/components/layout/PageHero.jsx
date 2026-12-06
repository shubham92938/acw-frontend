import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Eyebrow } from '@site/components/ui/primitives';

export function PageHero({ eyebrow, title, description, crumbs = [], children }) {
  return (
    <section className="relative overflow-hidden border-b border-line bg-white">
      <div className="blueprint-grid absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden />
      <div className="container-acw relative py-12 sm:py-16">
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
              <li><Link to="/" className="hover:text-primary">Home</Link></li>
              {crumbs.map((c) => (
                <li key={c.label} className="flex items-center gap-1">
                  <ChevronRight className="size-3.5" aria-hidden />
                  {c.to ? <Link to={c.to} className="hover:text-primary">{c.label}</Link> : <span aria-current="page" className="text-charcoal">{c.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
        )}
        {eyebrow && <Eyebrow className="mb-4">{eyebrow}</Eyebrow>}
        <h1 className="max-w-3xl text-3xl font-extrabold sm:text-[2.6rem] sm:leading-[1.1]">{title}</h1>
        {description && <p className="mt-4 max-w-2xl text-lg text-muted">{description}</p>}
        {children}
      </div>
    </section>
  );
}
