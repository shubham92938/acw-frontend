import { forwardRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Select } from '@/components/ui/primitives';
import { humanize } from '@/lib/utils';

export function useUserOptions() {
  return useQuery({ queryKey: ['options', 'users'], queryFn: () => api('/team/options'), staleTime: 300_000 });
}

export const UserSelect = forwardRef(({ placeholder = 'Unassigned', ...props }, ref) => {
  const q = useUserOptions();
  return (
    <Select ref={ref} {...props}>
      <option value="">{q.isPending ? 'Loading…' : placeholder}</option>
      {(q.data || []).map((u) => <option key={u._id} value={u._id}>{u.name}{u.role?.name ? ` · ${u.role.name}` : ''}</option>)}
    </Select>
  );
});

/** Plain enum select, labels humanised. */
export const EnumSelect = forwardRef(({ options, placeholder, labels = {}, ...props }, ref) => (
  <Select ref={ref} {...props}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => <option key={o} value={o}>{labels[o] || humanize(o)}</option>)}
  </Select>
));
