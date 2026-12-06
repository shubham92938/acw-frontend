import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Building2, SearchX } from 'lucide-react';
import { PageHero } from '@site/components/layout/PageHero';
import { usePageTitle } from '@site/components/layout/Layout';
import { Button } from '@site/components/ui/button';
import { Card, EmptyState, ErrorState, Skeleton } from '@site/components/ui/primitives';
import { HouseElevation } from '@site/components/ui/illustrations';
import { useProject, useProjects } from '@site/hooks/usePublic';
import { ProjectCard } from '@site/components/ProjectCard';
import { cn, humanize } from '@site/lib/utils';

const FILTERS = [{ id: '', label: 'All' }, { id: 'completed', label: 'Completed' }, { id: 'ongoing', label: 'Ongoing' }];

export function Projects() {
  usePageTitle('Projects');
  const [status, setStatus] = useState('');
  const { data, isLoading, isError, error, refetch } = useProjects(status);
  return (
    <>
      <PageHero crumbs={[{ label: 'Projects' }]} eyebrow="Portfolio" title="Homes we have designed and built" description="Projects shown here are published with the owner’s approval." />
      <section className="container-acw py-12">
        <div role="tablist" aria-label="Filter projects" className="mb-8 inline-flex rounded-full border border-line bg-white p-1">
          {FILTERS.map((f) => (
            <button key={f.id} role="tab" aria-selected={status === f.id} onClick={() => setStatus(f.id)} className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition-colors', status === f.id ? 'bg-primary text-white' : 'text-muted hover:text-charcoal')}>{f.label}</button>
          ))}
        </div>
        {isError && <ErrorState error={error} onRetry={refetch} />}
        {isLoading && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-80" />)}</div>}
        {data && data.length === 0 && (
          <EmptyState icon={Building2} title="Portfolio coming soon" description="We are preparing project case studies with our customers’ permission. Meanwhile, tell us about your plans.">
            <Button asChild><Link to="/quote">Request a Quote</Link></Button>
          </EmptyState>
        )}
        {data?.length > 0 && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{data.map((p) => <ProjectCard key={p._id} project={p} />)}</div>}
      </section>
    </>
  );
}

export function ProjectDetail() {
  const { id } = useParams();
  const { data: p, isLoading, isError, error, refetch } = useProject(id);
  const [active, setActive] = useState(0);
  usePageTitle(p?.title || 'Project');
  if (isLoading) return <div className="container-acw space-y-4 py-16"><Skeleton className="h-10 w-1/2" /><Skeleton className="aspect-[16/9]" /></div>;
  if (isError && [400, 404].includes(error?.status)) return <div className="container-acw py-20"><EmptyState icon={SearchX} title="Project not found" description="This project is not available."><Button asChild><Link to="/projects">Back to projects</Link></Button></EmptyState></div>;
  if (isError) return <div className="container-acw py-20"><ErrorState error={error} onRetry={refetch} /></div>;
  const images = [p.coverUrl, ...(p.gallery || [])].filter(Boolean);
  return (
    <>
      <PageHero crumbs={[{ label: 'Projects', to: '/projects' }, { label: p.title }]} eyebrow={humanize(p.category)} title={p.title} description={p.summary} />
      <section className="container-acw grid gap-8 py-12 lg:grid-cols-[1.7fr_1fr]">
        <div>
          <div className="aspect-[16/10] overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            {images.length ? <img src={images[active]} alt={`${p.title} — image ${active + 1}`} className="h-full w-full object-cover" /> : <HouseElevation />}
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((src, i) => (
                <button key={src} onClick={() => setActive(i)} aria-label={`Show image ${i + 1}`} className={cn('size-20 shrink-0 overflow-hidden rounded-lg border-2', i === active ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100')}>
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {p.highlights?.length > 0 && (
            <div className="mt-8">
              <h2 className="text-xl font-bold">Highlights</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-charcoal/85">{p.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
            </div>
          )}
        </div>
        <aside>
          <Card className="divide-y divide-line">
            {[['Location', p.location], ['Type', humanize(p.category)], ['Configuration', p.configuration], ['Built-up area', p.builtUpArea], ['Status', p.status], ['Completed', p.year]].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-5 py-3.5 text-sm"><dt className="text-muted">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
            ))}
          </Card>
          <Card className="mt-5 bg-soft/50 p-6">
            <h2 className="text-lg font-bold">Planning something similar?</h2>
            <p className="mt-1 text-sm text-muted">Tell us about your plot and requirements.</p>
            <Button asChild className="mt-4 w-full"><Link to={`/quote?ref=${encodeURIComponent(p.title)}`}>Request a Quote <ArrowRight /></Link></Button>
          </Card>
        </aside>
      </section>
    </>
  );
}
