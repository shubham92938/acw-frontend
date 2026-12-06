import { useQuery } from '@tanstack/react-query';
import { api } from '@site/lib/api';

const opts = { staleTime: 5 * 60_000 };
export const useCompany = () => useQuery({ queryKey: ['company'], queryFn: () => api('/public/company'), ...opts });
export const useServices = () => useQuery({ queryKey: ['services'], queryFn: () => api('/public/services'), ...opts });
export const useService = (slug) => useQuery({ queryKey: ['service', slug], queryFn: () => api(`/public/services/${slug}`), ...opts, retry: (n, e) => e?.status !== 404 && n < 2 });
export const useProjects = (status) => useQuery({ queryKey: ['projects', status], queryFn: () => api(`/public/projects${status ? `?status=${status}` : ''}`), ...opts });
export const useProject = (id) => useQuery({ queryKey: ['project', id], queryFn: () => api(`/public/projects/${id}`), ...opts, retry: (n, e) => e?.status !== 404 && e?.status !== 400 && n < 2 });
export const useDesigns = () => useQuery({ queryKey: ['designs'], queryFn: () => api('/public/designs'), ...opts });
export const useMaterials = () => useQuery({ queryKey: ['materials'], queryFn: () => api('/public/materials'), ...opts });
export const useTestimonials = () => useQuery({ queryKey: ['testimonials'], queryFn: () => api('/public/testimonials'), ...opts });
