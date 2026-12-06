import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Dialog } from 'radix-ui';
import { Menu, X, Phone } from 'lucide-react';
import { Logo } from './Logo';
import { Button } from '@site/components/ui/button';
import { useCompany } from '@site/hooks/usePublic';
import { cn } from '@site/lib/utils';

export const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About Us' },
  { to: '/services', label: 'Services' },
  { to: '/projects', label: 'Projects' },
  { to: '/designs', label: 'Designs' },
  { to: '/materials', label: 'Materials' },
  { to: '/contact', label: 'Contact' },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const { data: company } = useCompany();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <header className={cn('sticky top-0 z-40 border-b bg-white/95 backdrop-blur transition-shadow', scrolled ? 'border-line shadow-sm' : 'border-line/70')}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <div className="container-acw flex h-[72px] items-center justify-between gap-6">
        <Logo />
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} end={n.end} className={({ isActive }) => cn('relative px-3 py-2 text-[15px] font-medium text-charcoal/80 transition-colors hover:text-primary', isActive && 'text-primary after:absolute after:inset-x-3 after:-bottom-[17px] after:h-0.5 after:rounded-full after:bg-primary')}>
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild className="hidden sm:inline-flex"><Link to="/quote">Get a Quote</Link></Button>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
              <button type="button" className="grid size-11 place-items-center rounded-lg text-charcoal hover:bg-canvas lg:hidden" aria-label="Open menu"><Menu className="size-6" /></button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-charcoal/40 data-[state=open]:animate-in" />
              <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-[86%] max-w-sm flex-col bg-white shadow-xl focus:outline-none">
                <div className="flex h-[72px] items-center justify-between border-b border-line px-5">
                  <Dialog.Title className="font-display font-bold">Menu</Dialog.Title>
                  <Dialog.Description className="sr-only">Site navigation</Dialog.Description>
                  <Dialog.Close className="grid size-10 place-items-center rounded-lg hover:bg-canvas" aria-label="Close menu"><X className="size-5" /></Dialog.Close>
                </div>
                <nav aria-label="Mobile" className="flex-1 overflow-y-auto p-3">
                  {NAV.map((n) => (
                    <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('block rounded-lg px-4 py-3 text-base font-medium', isActive ? 'bg-soft text-primary' : 'text-charcoal hover:bg-canvas')}>{n.label}</NavLink>
                  ))}
                </nav>
                <div className="space-y-2 border-t border-line p-4">
                  <Button asChild className="w-full"><Link to="/quote">Get a Quote</Link></Button>
                  {company?.phone && <Button asChild variant="outline" className="w-full"><a href={`tel:${company.phone.replace(/\s/g, '')}`}><Phone /> Call {company.phone}</a></Button>}
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
