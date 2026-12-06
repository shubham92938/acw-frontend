import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { Card } from '@site/components/ui/primitives';
import { HouseElevation } from '@site/components/ui/illustrations';
import { cn, humanize } from '@site/lib/utils';

export function ProjectCard({ project: p }) {
  return (
    <Link to={`/projects/${p._id}`} className="group block">
      <Card className="overflow-hidden transition-shadow group-hover:shadow-[var(--shadow-lift)]">
        <div className="relative aspect-[4/3] overflow-hidden bg-canvas">
          {p.coverUrl ? <img src={p.coverUrl} alt={p.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <HouseElevation />}
          {p.status && <span className={cn('absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold', p.status === 'Completed' ? 'bg-success text-white' : 'bg-white text-warning')}>{p.status}</span>}
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{humanize(p.category)}</p>
          <h3 className="mt-1 text-lg font-bold group-hover:text-primary">{p.title}</h3>
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
            {p.location && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{p.location}</span>}
            {p.configuration && <span>{p.configuration}</span>}
            {p.builtUpArea && <span>{p.builtUpArea}</span>}
          </p>
        </div>
      </Card>
    </Link>
  );
}

