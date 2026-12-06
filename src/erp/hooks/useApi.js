import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@erp/lib/api';
import { qs } from '@erp/lib/utils';

/** List state (page, search, filters) lives in the URL so views are shareable and survive refresh. */
export function useListParams(defaults = {}) {
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => ({ page: 1, ...defaults, ...Object.fromEntries(sp.entries()) }), [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback((patch) => {
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => { if (v === '' || v === undefined || v === null) next.delete(k); else next.set(k, v); });
      if (!('page' in patch)) next.delete('page');
      return next;
    }, { replace: true });
  }, [setSp]);
  return [params, set];
}

export function useList(key, path, params, options = {}) {
  return useQuery({ queryKey: [key, params], queryFn: ({ signal }) => api(`${path}${qs(params)}`, { signal }), placeholderData: keepPreviousData, ...options });
}

export function useGet(key, path, options = {}) {
  return useQuery({ queryKey: Array.isArray(key) ? key : [key], queryFn: ({ signal }) => api(path, { signal }), enabled: Boolean(path), ...options });
}

/** Mutation with toast feedback and cache invalidation. */
export function useApiMutation(fn, { invalidate = [], success, onSuccess, onError, silent = false } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (data, vars) => {
      await Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: Array.isArray(k) ? k : [k] })));
      if (success && !silent) toast.success(typeof success === 'function' ? success(data, vars) : success);
      onSuccess?.(data, vars);
    },
    onError: (err, vars) => {
      const handled = onError ? onError(err, vars) : false; // return true from onError to suppress the toast
      if (!silent && handled !== true) toast.error(err.message || 'Something went wrong');
    },
  });
}

/** Maps server validation details onto react-hook-form fields. */
export function applyServerErrors(err, setError) {
  (err?.details || []).forEach((d) => { if (d.path) setError(d.path, { type: 'server', message: d.message }); });
}
