import { Link } from 'react-router-dom';
import { Clock, LockKeyhole, Mail, MapPin, Phone } from 'lucide-react';
import { Logo } from './Logo';
import { useCompany, useServices } from '@site/hooks/usePublic';

export const formatAddress = (a = {}) => [a.line1, a.line2, a.city, a.state && a.pincode ? `${a.state} ${a.pincode}` : a.state || a.pincode].filter(Boolean).join(', ');

export function Footer() {
  const { data: c } = useCompany();
  const { data: services } = useServices();
  const address = formatAddress(c?.address);
  return (
    <footer className="bg-footer text-white/75">
      <div className="container-acw grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">
            {c?.tagline || 'House design, structural planning, residential construction, material supply and site supervision — coordinated by one accountable team.'}
          </p>
        </div>
        <div>
          <h2 className="mb-4 font-display text-[15px] font-bold text-white">Services</h2>
          <ul className="space-y-2 text-sm">
            {(services || []).slice(0, 6).map((s) => <li key={s.slug}><Link className="hover:text-white" to={`/services/${s.slug}`}>{s.title}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="mb-4 font-display text-[15px] font-bold text-white">Company</h2>
          <ul className="space-y-2 text-sm">
            <li><Link className="hover:text-white" to="/about">About Us</Link></li>
            <li><Link className="hover:text-white" to="/projects">Projects</Link></li>
            <li><Link className="hover:text-white" to="/designs">House Designs</Link></li>
            <li><Link className="hover:text-white" to="/materials">Materials Catalogue</Link></li>
            <li><Link className="hover:text-white" to="/quote">Request a Quote</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-4 font-display text-[15px] font-bold text-white">Contact</h2>
          <ul className="space-y-3 text-sm">
            {address && <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-white/50" aria-hidden />{address}</li>}
            {c?.phone && <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0 text-white/50" aria-hidden /><a className="hover:text-white" href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a></li>}
            {c?.email && <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0 text-white/50" aria-hidden /><a className="hover:text-white" href={`mailto:${c.email}`}>{c.email}</a></li>}
            {c?.businessHours && <li className="flex gap-2.5"><Clock className="mt-0.5 size-4 shrink-0 text-white/50" aria-hidden />{c.businessHours}</li>}
            {!address && !c?.phone && !c?.email && <li><Link to="/contact" className="hover:text-white">Send us a message →</Link></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-acw flex flex-col gap-2 py-5 text-xs text-white/50 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} {c?.legalName || 'ACW — Ajay Construction Works'}. All rights reserved.</p>
          <div className="flex items-center gap-4">
            {c?.gstin && <p>GSTIN {c.gstin}</p>}
            {/* Staff-only ERP sign-in (customers don't have accounts). Plain <a>: the ERP is a separate area. */}
            <a href="/erp/login" rel="nofollow" className="inline-flex items-center gap-1 hover:text-white"><LockKeyhole className="size-3" aria-hidden />Staff login</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
