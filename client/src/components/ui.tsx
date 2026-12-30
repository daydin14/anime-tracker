import { Link } from 'react-router-dom';
import type { AnimeSummary, ListEntry } from '../lib/types';
import { STATUSES, displayTitle } from '../lib/types';
import { useStore } from '../stores/store';
import { formatScore } from '../lib/scores';

export function SkeletonRow() {
  return (
    <div className="flex gap-3 overflow-hidden" aria-label="Loading">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="w-36 shrink-0 sm:w-44">
          <div className="skeleton aspect-[2/3] w-full" />
          <div className="skeleton mt-2 h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <div className="card bg-base-200">
      <div className="card-body items-center text-center">
        <p className="text-lg font-semibold">{title}</p>
        {body && <p className="text-sm opacity-70">{body}</p>}
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="alert alert-error alert-soft">
      <span>{message}</span>
      {onRetry && <button className="btn btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function statusLabel(status: string): string {
  return STATUSES.find((s) => s.id === status)?.label ?? status;
}

export function AnimeCard({ anime }: { anime: AnimeSummary }) {
  const lang = useStore((s) => s.settings.titleLanguage);
  const entry = useStore((s) => s.entries.find((e) => e.animeId === anime.id));
  return (
    <Link to={`/anime/${anime.id}`} className="group block w-36 shrink-0 sm:w-44">
      <div className="relative overflow-hidden rounded-box">
        {anime.cover ? (
          <img src={anime.cover} alt="" loading="lazy" className="aspect-[2/3] w-full object-cover transition group-hover:scale-105" />
        ) : (
          <div className="flex aspect-[2/3] w-full items-center justify-center bg-base-300 text-3xl">?</div>
        )}
        {entry && <span className="badge badge-primary badge-sm absolute left-2 top-2">{statusLabel(entry.status)}</span>}
        {anime.averageScore != null && (
          <span className="badge badge-neutral badge-sm absolute bottom-2 right-2">★ {(anime.averageScore / 10).toFixed(1)}</span>
        )}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-medium leading-tight">{displayTitle(anime, lang)}</p>
      <p className="text-xs opacity-60">{[anime.format, anime.seasonYear, anime.episodes ? `${anime.episodes} eps` : null].filter(Boolean).join(' · ')}</p>
    </Link>
  );
}

export function AnimeRow({ title, items }: { title: string; items: AnimeSummary[] }) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
        {items.map((a) => <AnimeCard key={a.id} anime={a} />)}
      </div>
    </section>
  );
}

export function ProgressControl({ entry }: { entry: ListEntry }) {
  const increment = useStore((s) => s.increment);
  const updateEntry = useStore((s) => s.updateEntry);
  const total = entry.episodes;
  return (
    <div className="flex items-center gap-2">
      <button className="btn btn-xs btn-ghost" aria-label="Decrease progress"
        onClick={() => updateEntry(entry.animeId, { progress: Math.max(0, entry.progress - 1) })}>−</button>
      <span className="min-w-16 text-center text-sm tabular-nums">{entry.progress}{total ? ` / ${total}` : ''} eps</span>
      <button className="btn btn-xs btn-primary" aria-label="Add one episode" onClick={() => increment(entry.animeId)}>+1</button>
      {total ? <progress className="progress progress-primary w-20" value={entry.progress} max={total} /> : null}
    </div>
  );
}

export function ScoreBadge({ entry }: { entry: ListEntry }) {
  const scale = useStore((s) => s.settings.scoreScale);
  if (entry.score == null) return <span className="text-sm opacity-50">Unrated</span>;
  return <span className="badge badge-secondary badge-soft">★ {formatScore(entry.score, scale)}</span>;
}
