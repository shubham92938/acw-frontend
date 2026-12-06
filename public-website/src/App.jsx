import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { Layout } from '@/components/layout/Layout';
import Home from '@/pages/Home';
import { Skeleton } from '@/components/ui/primitives';

const About = lazy(() => import('@/pages/About'));
const Services = lazy(() => import('@/pages/Services').then((m) => ({ default: m.Services })));
const ServiceDetail = lazy(() => import('@/pages/Services').then((m) => ({ default: m.ServiceDetail })));
const Projects = lazy(() => import('@/pages/Projects').then((m) => ({ default: m.Projects })));
const ProjectDetail = lazy(() => import('@/pages/Projects').then((m) => ({ default: m.ProjectDetail })));
const Designs = lazy(() => import('@/pages/Catalogue').then((m) => ({ default: m.Designs })));
const Materials = lazy(() => import('@/pages/Catalogue').then((m) => ({ default: m.Materials })));
const Contact = lazy(() => import('@/pages/Contact'));
const Quote = lazy(() => import('@/pages/Quote'));
const NotFound = lazy(() => import('@/pages/NotFound'));

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } });
const Fallback = () => <div className="container-acw space-y-4 py-16"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-64" /></div>;

export default function App() {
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
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster position="top-center" richColors closeButton />
      </MotionConfig>
    </QueryClientProvider>
  );
}
