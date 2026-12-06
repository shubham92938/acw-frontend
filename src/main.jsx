import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { ERP_BASE, isErpPath } from './areas';
import './index.css';

/*
 * One frontend, two areas:
 *   /            public website (anyone)
 *   /erp/...     staff ERP (owner + team, login required)
 * Each area is a separate lazy chunk, so website visitors never download the ERP code.
 */
const SiteApp = lazy(() => import('./site/SiteApp'));
const ErpApp = lazy(() => import('./erp/ErpApp'));

const { pathname, search, hash } = window.location;
// Friendly shortcuts for staff: /login, /admin, /dashboard → ERP sign-in / dashboard
const SHORTCUTS = { '/login': `${ERP_BASE}/login`, '/admin': ERP_BASE, '/dashboard': ERP_BASE, '/forgot-password': `${ERP_BASE}/forgot-password` };
const shortcut = SHORTCUTS[pathname.replace(/\/+$/, '') || '/'];
if (shortcut) window.location.replace(shortcut + search + hash);

const erp = isErpPath(pathname);
document.documentElement.classList.add(erp ? 'erp' : 'site');
if (erp) {
  // Keep the staff area out of search engines (robots.txt also disallows /erp).
  const meta = document.createElement('meta');
  meta.name = 'robots'; meta.content = 'noindex, nofollow';
  document.head.appendChild(meta);
  document.title = 'ACW ERP';
}

const Boot = () => <div className="grid min-h-dvh place-items-center" aria-busy="true"><span className="size-8 animate-spin rounded-full border-2 border-soft border-t-primary" aria-label="Loading" /></div>;

if (!shortcut) {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <Suspense fallback={<Boot />}>{erp ? <ErpApp /> : <SiteApp />}</Suspense>
    </StrictMode>,
  );
}
