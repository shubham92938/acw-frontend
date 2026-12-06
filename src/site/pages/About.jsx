import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, Eye, Handshake, ShieldCheck } from 'lucide-react';
import { PageHero } from '@site/components/layout/PageHero';
import { usePageTitle } from '@site/components/layout/Layout';
import { Button } from '@site/components/ui/button';
import { Card, SectionHeading } from '@site/components/ui/primitives';
import { Reveal } from '@site/components/ui/reveal';
import { HouseElevation } from '@site/components/ui/illustrations';
import { ServiceIcon } from '@site/components/ui/icons';
import { useCompany, useServices } from '@site/hooks/usePublic';

const VALUES = [
  { icon: Eye, title: 'Transparency', text: 'Separate, itemised billing for design, materials, labour and supervision.' },
  { icon: ShieldCheck, title: 'Quality & safety', text: 'Stage-wise checks before the next stage of work begins.' },
  { icon: ClipboardCheck, title: 'Accountability', text: 'Daily site records, issue tracking and clear ownership of every task.' },
  { icon: Handshake, title: 'Partnership', text: 'Decisions are made with you — designs, changes and extra work need your approval.' },
];

export default function About() {
  usePageTitle('About Us');
  const { data: c } = useCompany();
  const { data: services } = useServices();
  return (
    <>
      <PageHero crumbs={[{ label: 'About Us' }]} eyebrow="About ACW" title="ACW — Ajay Construction Works" description={c?.tagline || 'A design-and-build construction firm for homeowners who want clarity at every step.'} />
      <section className="container-acw grid items-center gap-10 py-14 lg:grid-cols-2">
        <Reveal>
          <h2 className="text-2xl font-bold sm:text-3xl">Who we are</h2>
          <div className="mt-4 space-y-4 leading-relaxed text-charcoal/85">
            {c?.aboutIntro ? c.aboutIntro.split(/\n+/).map((p) => <p key={p}>{p}</p>) : (
              <>
                <p>ACW — Ajay Construction Works brings house design, structural planning, construction, material supply and site supervision together under one team, so homeowners deal with a single accountable partner.</p>
                <p>We plan every home floor by floor, record work on site every day and bill materials on what is actually delivered — so you always know where your project stands.</p>
              </>
            )}
          </div>
          {(c?.principal || c?.yearEstablished) && (
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              {c?.principal && <div className="rounded-xl border border-line bg-white p-4"><dt className="text-xs uppercase tracking-wide text-muted">Led by</dt><dd className="mt-1 font-semibold">{c.principal}</dd></div>}
              {c?.yearEstablished && <div className="rounded-xl border border-line bg-white p-4"><dt className="text-xs uppercase tracking-wide text-muted">Established</dt><dd className="mt-1 font-semibold">{c.yearEstablished}</dd></div>}
            </dl>
          )}
        </Reveal>
        <Reveal delay={0.1}><Card className="overflow-hidden"><HouseElevation variant="classic" className="aspect-[3/2]" /></Card></Reveal>
      </section>

      {c?.philosophy && (
        <section className="border-y border-line bg-white py-12">
          <div className="container-acw max-w-3xl text-center">
            <h2 className="text-2xl font-bold">Our philosophy</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">{c.philosophy}</p>
          </div>
        </section>
      )}

      <section className="container-acw py-14">
        <SectionHeading align="center" title="What we stand for" />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {VALUES.map((v, i) => (
            <Reveal key={v.title} delay={i * 0.05}><Card className="h-full p-6"><v.icon className="size-6 text-primary" aria-hidden /><h3 className="mt-4 font-bold">{v.title}</h3><p className="mt-1.5 text-sm text-muted">{v.text}</p></Card></Reveal>
          ))}
        </div>
      </section>

      <section className="container-acw pb-16">
        <Card className="p-6 sm:p-8">
          <h2 className="text-xl font-bold">What we can do for you</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(services || []).map((s) => <li key={s.slug}><Link to={`/services/${s.slug}`} className="flex items-center gap-3 rounded-xl p-2 text-sm font-semibold hover:bg-canvas"><ServiceIcon name={s.icon} className="size-5 text-primary" />{s.title}</Link></li>)}
          </ul>
          <Button asChild className="mt-6"><Link to="/quote">Start your project <ArrowRight /></Link></Button>
        </Card>
      </section>
    </>
  );
}
