import { lazy } from 'react';
import { createBrowserRouter, RouterProvider, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/auth/AuthProvider';
import { AppShell, RequirePerm } from '@/components/layout/AppShell';
import Login from '@/pages/auth/Login';
import { AcceptInvite, ForgotPassword, ResetPassword, SessionExpired } from '@/pages/auth/Recovery';
import { ForbiddenPage, NotFoundPage } from '@/pages/system/SystemPages';
import ModulePending from '@/pages/system/ModulePending';
import { ROUTES } from '@/routes';

const Dashboard = lazy(() => import('@/features/dashboard/Dashboard'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (n, e) => ![401, 403, 404, 422].includes(e?.status) && n < 2 },
  },
});

const guard = (perms, el) => <RequirePerm perms={perms}>{el}</RequirePerm>;
/** Permissions are declared on the module route and guard the whole subtree. */
const toRoute = (r) => ({
  path: r.path,
  index: r.index,
  handle: r.crumb ? { crumb: r.crumb } : undefined,
  element: r.element ? (r.perms?.length ? guard(r.perms, r.element) : r.element) : r.pending ? <ModulePending title={r.pending} /> : (r.perms?.length ? guard(r.perms, <Outlet />) : <Outlet />),
  children: r.children?.map(toRoute),
});

const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/reset-password', element: <ResetPassword /> },
  { path: '/accept-invite', element: <AcceptInvite /> },
  { path: '/session-expired', element: <SessionExpired /> },
  {
    path: '/',
    element: <AppShell />,
    handle: { crumb: 'Dashboard' },
    children: [
      { index: true, element: guard(['dashboard:view'], <Dashboard />) },
      ...ROUTES.map(toRoute),
      { path: 'forbidden', element: <ForbiddenPage />, handle: { crumb: 'Access denied' } },
      { path: '*', element: <NotFoundPage />, handle: { crumb: 'Not found' } },
    ],
  },
]);

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <RouterProvider router={router} />
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
