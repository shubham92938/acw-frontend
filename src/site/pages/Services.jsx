import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Check, SearchX, Sparkles } from 'lucide-react';
import { PageHero } from '@site/components/layout/PageHero';
import { usePageTitle } from '@site/components/layout/Layout';
import { Button } from '@site/components/ui/button';
import { Card, ErrorState, Skeleton, EmptyState } from '@site/components/ui/primitives';
import { Reveal } from '@site/components/ui/reveal';
import { ServiceIcon } from '@site/components/ui/icons';
import { useService, useServices } from '@site/hooks/usePublic';

export function Services() {
  usePageTitle('Services');
  const { data, isLoading, isError, error, refetch } = useServices();
  return (
    <>
      <PageHero crumbs={[{ label: 'Services' }]} eyebrow="What we do" title="Construction services for every stage of your home" description="From the first floor plan to the final coat of paint, choose one service or let us handle the complete project." />
      <section className="container-acw py-14">
        {isError && <ErrorState error={error} onRetry={refetch} />}
        <div className="grid gap-5 md:grid-cols-2">
          {isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56" />)}
          {data?.map((s, i) => (
            <Reveal key={s.slug} delay={(i % 2) * 0.05}>
              <Card className="flex h-full flex-col p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-soft text-primary"><ServiceIcon name={s.icon} className="size-6" /></span>
                  <div>
                    <h2 className="text-xl font-bold">{s.title}</h2>
                    <p className="mt-1 text-muted">{s.shortDescription}</p>
                  </div>
                </div>
                {s.included?.length > 0 && (
                  <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                    {s.included.slice(0, 4).map((x) => <li key={x} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{x}</li>)}
                  </ul>
                )}
                <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
                  <Button asChild size="sm"><Link to={`/services/${s.slug}`}>View details <ArrowRight /></Link></Button>
                  <Button asChild size="sm" variant="outline"><Link to={`/quote?service=${encodeURIComponent(s.title)}`}>Enquire</Link></Button>
                </div>
              </Card>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}

export function ServiceDetail() {
  const { slug } = useParams();
  const { data: s, isLoading, isError, error, refetch } = useService(slug);
  usePageTitle(s?.title || 'Service');
  if (isLoading) return <div className="container-acw space-y-4 py-16"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-5 w-1/2" /><Skeleton className="mt-8 h-64" /></div>;
  if (isError && error?.status === 404) return <div className="container-acw py-20"><EmptyState icon={SearchX} title="Service not found" description="This service may have been renamed or removed."><Button asChild><Link to="/services">See all services</Link></Button></EmptyState></div>;
  if (isError) return <div className="container-acw py-20"><ErrorState error={error} onRetry={refetch} /></div>;
  return (
    <>
      <PageHero crumbs={[{ label: 'Services', to: '/services' }, { label: s.title }]} title={s.title} description={s.shortDescription}>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild size="lg"><Link to={`/quote?service=${encodeURIComponent(s.title)}`}>Request a Quote <ArrowRight /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/contact">Talk to us</Link></Button>
        </div>
      </PageHero>
      <section className="container-acw grid gap-8 py-14 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-8">
          {s.imageUrl && <img src={s.imageUrl} alt="" className="aspect-[16/9] w-full rounded-[var(--radius-card)] border border-line object-cover" />}
          <div>
            <h2 className="text-xl font-bold">Overview</h2>
            <p className="mt-3 leading-relaxed text-charcoal/85">{s.description}</p>
          </div>
          {s.included?.length > 0 && (
            <div>
              <h2 className="text-xl font-bold">What’s included</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {s.included.map((x) => <li key={x} className="flex gap-3 rounded-xl border border-line bg-white p-4 text-sm"><Check className="size-5 shrink-0 text-success" aria-hidden />{x}</li>)}
              </ul>
            </div>
          )}
        </div>
        <aside className="space-y-5">
          {s.benefits?.length > 0 && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles className="size-5 text-primary" aria-hidden />Benefits</h2>
              <ul className="mt-4 space-y-3">{s.benefits.map((b) => <li key={b} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{b}</li>)}</ul>
            </Card>
          )}
          {s.related?.length > 0 && (
            <Card className="p-6">
              <h2 className="text-lg font-bold">Related services</h2>
              <ul className="mt-3 divide-y divide-line">
                {s.related.map((r) => (
                  <li key={r.slug}><Link to={`/services/${r.slug}`} className="group flex items-center gap-3 py-3"><ServiceIcon name={r.icon} className="size-5 text-primary" /><span className="flex-1 text-sm font-semibold group-hover:text-primary">{r.title}</span><ArrowRight className="size-4 text-muted" /></Link></li>
                ))}
              </ul>
            </Card>
          )}
        </aside>
      </section>
    </>
  );
}
