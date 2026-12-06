import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from './primitives';
import { cn } from '@erp/lib/utils';

export function SearchInput({ value, onChange, placeholder = 'Search', className, delay = 300 }) {
  const [v, setV] = useState(value || '');
  useEffect(() => setV(value || ''), [value]);
  useEffect(() => {
    if (v === (value || '')) return undefined;
    const t = setTimeout(() => onChange(v), delay);
    return () => clearTimeout(t);
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <label className={cn('relative block', className)}>
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <Input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="pl-9 pr-8" />
      {v && <button type="button" onClick={() => { setV(''); onChange(''); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:bg-canvas" aria-label="Clear search"><X className="size-3.5" /></button>}
    </label>
  );
}
