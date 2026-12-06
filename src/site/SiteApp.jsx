import { lazy, Suspense, useEffect } from 'react';
import { ERP_BASE, goToArea } from '../areas';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { Layout } from '@site/components/layout/Layout';
import Home from '@site/pages/Home';
import { Skeleton } from '@site/components/ui/primitives';

const About = lazy(() => import('@site/pages/About'));
const Services = lazy(() => import('@site/pages/Services').then((m) => ({ default: m.Services })));
const ServiceDetail = lazy(() => import('@site/pages/Services').then((m) => ({ default: m.ServiceDetail })));
const Projects = lazy(() => import('@site/pages/Projects').then((m) => ({ default: m.Projects })));
const ProjectDetail = lazy(() => import('@site/pages/Projects').then((m) => ({ default: m.ProjectDetail })));
const Designs = lazy(() => import('@site/pages/Catalogue').then((m) => ({ default: m.Designs })));
const Materials = lazy(() => import('@site/pages/Catalogue').then((m) => ({ default: m.Materials })));
const Contact = lazy(() => import('@site/pages/Contact'));
const Quote = lazy(() => import('@site/pages/Quote'));
const NotFound = lazy(() => import('@site/pages/NotFound'));

/** Staff links (/erp/..., /login) leave the website router with a full page load. */
function ToErp({ to }) {
  const target = to || window.location.pathname + window.location.search;
  useEffect(() => { goToArea(target); }, [target]);
  return <Fallback />;
}

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } });
const Fallback = () => <div className="container-acw space-y-4 py-16"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-64" /></div>;

export default function SiteApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Suspense fallback={<Fallback />}>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="about" element={<About />} />
                <Route path="services" element={<Services />} />
                <Route path="services/:slug" element={<ServiceDetail />} />
                <Route path="projects" element={<Projects />} />
                <Route path="projects/:id" element={<ProjectDetail />} />
                <Route path="designs" element={<Designs />} />
                <Route path="materials" element={<Materials />} />
                <Route path="contact" element={<Contact />} />
                <Route path="quote" element={<Quote />} />
                <Route path="*" element={<NotFound />} />
              </Route>
              <Route path={`${ERP_BASE.slice(1)}/*`} element={<ToErp />} />
              <Route path="login" element={<ToErp to={`${ERP_BASE}/login`} />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster position="top-center" richColors closeButton />
      </MotionConfig>
    </QueryClientProvider>
  );
}
