import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../stores/store';
import { STATUSES, displayTitle, type ListStatus } from '../lib/types';
import { EmptyState, ProgressControl, ScoreBadge } from '../components/ui';

type Sort = 'updated' | 'title' | 'score' | 'progress';

export default function ListsPage() {
  const entries = useStore((s) => s.entries);
  const lang = useStore((s) => s.settings.titleLanguage);
  const [tab, setTab] = useState<ListStatus | 'all'>('all');
  const [sort, setSort] = useState<Sort>('updated');
  const [filter, setFilter] = useState('');

  const visible = useMemo(() => {
    let list = entries.filter((e) => (tab === 'all' || e.status === tab) &&
      displayTitle(e, lang).toLowerCase().includes(filter.toLowerCase()));
    list = [...list].sort((a, b) => {
      if (sort === 'title') return displayTitle(a, lang).localeCompare(displayTitle(b, lang));
      if (sort === 'score') return (b.score ?? -1) - (a.score ?? -1);
      if (sort === 'progress') return b.progress - a.progress;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return list;
  }, [entries, tab, sort, filter, lang]);

  const grouped = tab === 'all' && !filter;

  const renderList = (list: typeof visible) => (
    <div className="grid gap-3">
      {list.map((e) => (
        <div key={e.animeId} className="card card-side bg-base-200">
          {e.cover && <figure className="w-16 shrink-0 sm:w-20"><img src={e.cover} alt="" loading="lazy" className="h-full w-full object-cover" /></figure>}
          <div className="card-body gap-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/anime/${e.animeId}`} className="font-semibold leading-tight hover:underline">{displayTitle(e, lang)}</Link>
              <ScoreBadge entry={e} />
              {e.rewatchCount > 0 && <span className="badge badge-ghost badge-sm">↻ {e.rewatchCount}</span>}
            </div>
            <p className="text-xs opacity-60">{[e.format, e.seasonYear, e.genres.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}</p>
            <ProgressControl entry={e} />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">My Lists</h1>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" className="tabs tabs-box">
          <button role="tab" className={`tab ${tab === 'all' ? 'tab-active' : ''}`} onClick={() => setTab('all')}>
            All ({entries.length})
          </button>
          {STATUSES.map((s) => (
            <button key={s.id} role="tab" className={`tab ${tab === s.id ? 'tab-active' : ''}`} onClick={() => setTab(s.id)}>
              {s.label} ({entries.filter((e) => e.status === s.id).length})
            </button>
          ))}
        </div>
        <input className="input input-bordered input-sm" placeholder="Filter titles…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <select className="select select-bordered select-sm" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="updated">Recently updated</option>
          <option value="title">Title</option>
          <option value="score">Your score</option>
          <option value="progress">Progress</option>
        </select>
      </div>
      {entries.length === 0 ? (
        <EmptyState title="Your lists are empty" body="Find something on Discover or Search and add it — it lives in this browser, export anytime from Settings." />
      ) : visible.length === 0 ? (
        <EmptyState title="Nothing here" body="No entries match this tab/filter." />
      ) : grouped ? (
        STATUSES.map((s) => {
          const list = visible.filter((e) => e.status === s.id);
          if (!list.length) return null;
          return (
            <section key={s.id} className="space-y-3">
              <h2 className="text-xl font-bold">{s.label} <span className="text-sm opacity-50">({list.length})</span></h2>
              {renderList(list)}
            </section>
          );
        })
      ) : renderList(visible)}
    </div>
  );
}
