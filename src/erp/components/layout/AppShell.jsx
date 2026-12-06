import { Suspense, useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { MobileNav } from './MobileNav';
import { useAuth } from '@erp/auth/AuthProvider';
import { PageLoader } from '@erp/components/ui/states';
import { LogoMark } from './Logo';

export function FullScreenLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col items-center gap-3"><LogoMark className="size-11 animate-pulse" /><p className="text-sm text-muted">Loading ACW ERP…</p></div>
    </div>
  );
}

export function AppShell() {
  const { isLoading, isAuthenticated, expired } = useAuth();
  const location = useLocation();
  useEffect(() => { document.getElementById('main')?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [location.pathname]);
  if (isLoading) return <FullScreenLoader />;
  if (expired) return <Navigate to="/session-expired" replace state={{ from: location }} />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <Sidebar />
      <div className="lg:pl-[232px]">
        <Topbar />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-6 outline-none sm:px-6 lg:pb-10 lg:pt-7">
          <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
        </main>
      </div>
      <MobileNav />
    </div>
  );
}

/** Route guard: renders a permission-denied state when the user lacks all of `perms`. */
export function RequirePerm({ perms, children }) {
  const { can } = useAuth();
  if (perms?.length && !can(...perms)) return <Navigate to="/forbidden" replace />;
  return children;
}
