import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dialog } from 'radix-ui';
import { Info, Layers, Package, PencilRuler, Search, X } from 'lucide-react';
import { PageHero } from '@site/components/layout/PageHero';
import { usePageTitle } from '@site/components/layout/Layout';
import { Button } from '@site/components/ui/button';
import { Card, EmptyState, ErrorState, Input, Skeleton } from '@site/components/ui/primitives';
import { PlanSketch, HouseElevation } from '@site/components/ui/illustrations';
import { useDesigns, useMaterials } from '@site/hooks/usePublic';
import { cn, formatINR, humanize } from '@site/lib/utils';

function Chips({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)} className={cn('rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors', value === o ? 'border-primary bg-primary text-white' : 'border-line bg-white text-charcoal hover:border-primary/40')}>
          {o === 'all' ? 'All' : humanize(o)}
        </button>
      ))}
    </div>
  );
}

export function Designs() {
  usePageTitle('House Designs');
  const { data, isLoading, isError, error, refetch } = useDesigns();
  const [style, setStyle] = useState('all');
  const [open, setOpen] = useState(null);
  const styles = useMemo(() => ['all', ...new Set((data || []).map((d) => d.style))], [data]);
  const list = (data || []).filter((d) => style === 'all' || d.style === style);
  return (
    <>
      <PageHero crumbs={[{ label: 'Designs' }]} eyebrow="Design ideas" title="House designs and elevations" description="Explore design concepts prepared by our team. Every home we design is customised to your plot, family and budget." />
      <section className="container-acw py-12">
        {styles.length > 2 && <div className="mb-8"><Chips label="Filter by style" options={styles} value={style} onChange={setStyle} /></div>}
        {isError && <ErrorState error={error} onRetry={refetch} />}
        {isLoading && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72" />)}</div>}
        {data && data.length === 0 && (
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <Card className="overflow-hidden"><PlanSketch className="aspect-[16/11]" /></Card>
            <div>
              <h2 className="text-2xl font-bold">Your home, designed around you</h2>
              <p className="mt-3 text-muted">Our design gallery is being prepared. Every plan we create starts with your plot dimensions, orientation, family requirements and budget — then we revise floor by floor until you approve it.</p>
              <ul className="mt-5 space-y-2 text-sm">
                {['Floor-wise plans (ground, first, second, terrace)', 'Front elevation concepts', 'Revisions with a clear version history', 'Approved set before construction'].map((x) => <li key={x} className="flex gap-2"><PencilRuler className="size-4 text-primary" aria-hidden />{x}</li>)}
              </ul>
              <Button asChild className="mt-6"><Link to="/quote?service=House%20Design%20%26%20Planning">Discuss your design</Link></Button>
            </div>
          </div>
        )}
        {list.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((d) => (
              <button key={d._id} type="button" onClick={() => setOpen(d)} className="group text-left">
                <Card className="overflow-hidden transition-shadow group-hover:shadow-[var(--shadow-lift)]">
                  <div className="aspect-[4/3] overflow-hidden bg-canvas">{d.imageUrls?.[0] ? <img src={d.imageUrls[0]} alt={d.title} loading="lazy" className="h-full w-full object-cover" /> : d.category === 'floor_plan' ? <PlanSketch /> : <HouseElevation />}</div>
                  <div className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{humanize(d.style)} · {humanize(d.category)}</p>
                    <h3 className="mt-1 font-bold group-hover:text-primary">{d.title}</h3>
                    <p className="mt-1 text-sm text-muted">{[d.floors, d.plotSize].filter(Boolean).join(' · ')}</p>
                  </div>
                </Card>
              </button>
            ))}
          </div>
        )}
      </section>
      <Dialog.Root open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-charcoal/60" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white shadow-2xl focus:outline-none">
            {open && (
              <>
                <div className="aspect-[16/10] bg-canvas">{open.imageUrls?.[0] ? <img src={open.imageUrls[0]} alt={open.title} className="h-full w-full object-contain" /> : <HouseElevation />}</div>
                <div className="p-6">
                  <Dialog.Title className="text-xl font-bold">{open.title}</Dialog.Title>
                  <Dialog.Description className="mt-1 text-sm text-muted">{[humanize(open.style), open.floors, open.plotSize].filter(Boolean).join(' · ')}</Dialog.Description>
                  {open.description && <p className="mt-4 text-charcoal/85">{open.description}</p>}
                  <Button asChild className="mt-6"><Link to={`/quote?source=design_enquiry&ref=${encodeURIComponent(open.title)}`}>Enquire about this design</Link></Button>
                </div>
                <Dialog.Close className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/90 shadow" aria-label="Close"><X className="size-4" /></Dialog.Close>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

export function Materials() {
  usePageTitle('Materials Catalogue');
  const { data, isLoading, isError, error, refetch } = useMaterials();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const cats = useMemo(() => ['all', ...new Set((data || []).map((m) => m.category))], [data]);
  const list = (data || []).filter((m) => (cat === 'all' || m.category === cat) && (!q || `${m.name} ${m.brand || ''} ${m.grade || ''}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHero crumbs={[{ label: 'Materials' }]} eyebrow="Material supply" title="Construction materials catalogue" description="Materials we supply to construction sites. Final rates are agreed per project and billed on the quantity actually delivered to your site." />
      <section className="container-acw py-12">
        <Card className="mb-8 flex gap-3 border-primary/20 bg-soft/40 p-4 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <p>This is an informational catalogue, not a stock list. Availability and rates depend on brand, quantity and site location — <Link to="/quote?source=material_enquiry" className="font-semibold text-primary hover:underline">request a quote</Link> for your project.</p>
        </Card>
        {data?.length > 0 && (
          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <Chips label="Filter by category" options={cats} value={cat} onChange={setCat} />
            <label className="relative block lg:w-72">
              <span className="sr-only">Search materials</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search materials" className="pl-9" />
            </label>
          </div>
        )}
        {isError && <ErrorState error={error} onRetry={refetch} />}
        {isLoading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-40" />)}</div>}
        {data && data.length === 0 && (
          <EmptyState icon={Package} title="Catalogue being updated" description="We supply cement, TMT steel, sand, aggregate, bricks and blocks, tiles, paint and more. Contact us for current brands and rates.">
            <Button asChild><Link to="/quote?source=material_enquiry&service=Construction%20Material%20Supply">Ask for material rates</Link></Button>
          </EmptyState>
        )}
        {data?.length > 0 && list.length === 0 && <EmptyState icon={Search} title="No materials match" description="Try a different category or search term." />}
        {list.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {list.map((m) => (
              <Card key={m._id} className="flex flex-col overflow-hidden">
                <div className="grid aspect-[16/10] place-items-center bg-canvas">{m.imageUrl ? <img src={m.imageUrl} alt={m.name} loading="lazy" className="h-full w-full object-cover" /> : <Layers className="size-10 text-primary/30" aria-hidden />}</div>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">{humanize(m.category)}</p>
                  <h3 className="mt-1 font-bold">{m.name}</h3>
                  <p className="text-sm text-muted">{[m.brand, m.grade].filter(Boolean).join(' · ') || '\u00a0'}</p>
                  {m.description && <p className="mt-2 line-clamp-2 text-sm text-charcoal/80">{m.description}</p>}
                  <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                    <p className="text-sm">{m.indicativePrice ? <><span className="font-bold text-primary">{formatINR(m.indicativePrice)}</span><span className="text-muted"> / {m.unit} <span className="text-xs">(indicative)</span></span></> : <span className="text-muted">Per {m.unit}</span>}</p>
                    <Link to={`/quote?source=material_enquiry&ref=${encodeURIComponent(m.name)}`} className="text-sm font-semibold text-primary hover:underline">Enquire</Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
