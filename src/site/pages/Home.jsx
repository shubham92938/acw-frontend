import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ClipboardList, FileCheck2, HardHat, KeyRound, MessagesSquare, PencilRuler, Phone, Quote, Truck } from 'lucide-react';
import { Button } from '@site/components/ui/button';
import { Card, Eyebrow, SectionHeading, Skeleton, ErrorState } from '@site/components/ui/primitives';
import { Reveal } from '@site/components/ui/reveal';
import { ServiceIcon } from '@site/components/ui/icons';
import { HouseElevation } from '@site/components/ui/illustrations';
import { usePageTitle } from '@site/components/layout/Layout';
import { useCompany, useProjects, useServices, useTestimonials } from '@site/hooks/usePublic';
import { ProjectCard } from '@site/components/ProjectCard';

const PRINCIPLES = [
  { icon: ClipboardList, title: 'Stage-wise tracking', text: 'Every project moves through defined construction stages with daily site records.' },
  { icon: Truck, title: 'Billing on actual supply', text: 'Material invoices are based on quantities verified at your site, not estimates.' },
  { icon: FileCheck2, title: 'Approved designs only', text: 'Construction starts from drawings you have reviewed and approved, floor by floor.' },
  { icon: HardHat, title: 'Supervised execution', text: 'Supervisors record work done, labour and materials on site every day.' },
];

const PROCESS = [
  { icon: MessagesSquare, title: 'Consultation', text: 'Plot, family needs and budget discussion.' },
  { icon: PencilRuler, title: 'Design & approval', text: 'Floor plans and elevations revised until approved.' },
  { icon: HardHat, title: 'Construction', text: 'Supervised execution with stage-wise updates.' },
  { icon: KeyRound, title: 'Handover', text: 'Final inspection, documents and keys.' },
];

export default function Home() {
  usePageTitle(null);
  const { data: company } = useCompany();
  const services = useServices();
  const projects = useProjects();
  const { data: testimonials } = useTestimonials();
  const featured = (projects.data || []).slice(0, 3);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="container-acw grid items-center gap-10 py-12 lg:grid-cols-[1.05fr_1fr] lg:py-16">
          <Reveal>
            <Eyebrow>Design · Construction · Materials</Eyebrow>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-[3.4rem]">
              We build your home from first sketch to final handover.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              House design, structural planning, residential construction, site supervision and construction material supply — managed by one accountable team at ACW — Ajay Construction Works.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to="/quote">Request a Quote <ArrowRight /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link to="/services">Explore Services</Link></Button>
            </div>
            <ul className="mt-10 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
              {['Floor-wise design approvals', 'Transparent material billing', 'Daily site records', 'Single point of contact'].map((t) => (
                <li key={t} className="flex items-center gap-2 text-sm font-medium text-charcoal/85"><CheckCircle2 className="size-4 text-success" aria-hidden />{t}</li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1} className="relative">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[20px] border border-line bg-white shadow-[var(--shadow-lift)]">
              {featured[0]?.coverUrl ? (
                <img src={featured[0].coverUrl} alt={featured[0].title} className="h-full w-full object-cover" />
              ) : (
                <HouseElevation />
              )}
              {featured[0] && (
                <Link to={`/projects/${featured[0]._id}`} className="absolute bottom-4 left-4 right-4 rounded-xl bg-charcoal/85 px-4 py-2.5 text-sm text-white backdrop-blur sm:right-auto">
                  <strong className="font-semibold">{featured[0].title}</strong>{featured[0].location && <span className="text-white/75"> · {featured[0].location}</span>}
                </Link>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Services */}
      <section className="py-14" aria-labelledby="services-h">
        <div className="container-acw">
          <SectionHeading
            title={<span id="services-h">Our services</span>}
            description="Everything needed to plan and build a home, coordinated under one roof."
            action={<Link to="/services" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">All services <ArrowRight className="size-4" /></Link>}
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.isLoading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40" />)}
            {services.isError && <div className="sm:col-span-2 lg:col-span-3"><ErrorState error={services.error} onRetry={services.refetch} /></div>}
            {services.data?.slice(0, 6).map((s, i) => (
              <Reveal key={s.slug} delay={i * 0.04}>
                <Link to={`/services/${s.slug}`} className="group block h-full">
                  <Card className="flex h-full flex-col p-6 transition-all group-hover:-translate-y-0.5 group-hover:border-primary/30 group-hover:shadow-[var(--shadow-lift)]">
                    <span className="grid size-11 place-items-center rounded-xl bg-soft text-primary"><ServiceIcon name={s.icon} className="size-5" /></span>
                    <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                    <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{s.shortDescription}</p>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">Learn more <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
                  </Card>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Process + CTA */}
      <section className="pb-14">
        <div className="container-acw grid gap-5 lg:grid-cols-[1.6fr_1fr]">
          <Card className="p-6 sm:p-8">
            <Eyebrow>How we work</Eyebrow>
            <h2 className="mt-3 text-2xl font-bold">A clear four-step process</h2>
            <ol className="mt-6 grid gap-5 sm:grid-cols-4">
              {PROCESS.map((p, i) => (
                <li key={p.title} className="relative">
                  <span className="grid size-10 place-items-center rounded-full border-2 border-primary bg-white text-primary"><p.icon className="size-4.5" aria-hidden /></span>
                  <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted">Step {i + 1}</p>
                  <h3 className="mt-0.5 font-bold">{p.title}</h3>
                  <p className="mt-1 text-sm text-muted">{p.text}</p>
                </li>
              ))}
            </ol>
          </Card>
          <div className="flex flex-col justify-between rounded-[var(--radius-card)] bg-primary p-6 text-white sm:p-8">
            <div>
              <h2 className="text-2xl font-bold text-white">Planning to build on your plot?</h2>
              <p className="mt-2 text-white/80">Share your plot details and requirements. We will get back to you to discuss design, construction and cost.</p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild variant="light"><Link to="/quote">Request a Quote</Link></Button>
              {company?.phone && <a href={`tel:${company.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-2 text-sm font-medium text-white/90 hover:text-white"><Phone className="size-4" />{company.phone}</a>}
            </div>
          </div>
        </div>
      </section>

      {/* Principles */}
      <section className="border-y border-line bg-white py-14">
        <div className="container-acw">
          <SectionHeading align="center" title="Why homeowners work with ACW" description="Our way of working is designed around transparency and accountability." />
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PRINCIPLES.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.05} className="text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-soft text-primary"><p.icon className="size-5" aria-hidden /></span>
                <h3 className="mt-4 font-bold">{p.title}</h3>
                <p className="mt-1.5 text-sm text-muted">{p.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Projects (only if published) */}
      {featured.length > 0 && (
        <section className="py-14">
          <div className="container-acw">
            <SectionHeading title="Recent projects" description="A selection of homes we have designed and built." action={<Link to="/projects" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">View all <ArrowRight className="size-4" /></Link>} />
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{featured.map((p) => <ProjectCard key={p._id} project={p} />)}</div>
          </div>
        </section>
      )}

      {/* Testimonials (only consented, published entries from the ERP) */}
      {testimonials?.length > 0 && (
        <section className="pb-14">
          <div className="container-acw">
            <SectionHeading title="What our customers say" />
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {testimonials.slice(0, 3).map((t) => (
                <Card key={t._id} className="p-6">
                  <Quote className="size-6 text-primary/40" aria-hidden />
                  <blockquote className="mt-3 text-[15px] leading-relaxed">{t.quote}</blockquote>
                  <p className="mt-4 text-sm font-semibold">{t.customerName}</p>
                  <p className="text-xs text-muted">{[t.projectLabel, t.location].filter(Boolean).join(' · ')}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
