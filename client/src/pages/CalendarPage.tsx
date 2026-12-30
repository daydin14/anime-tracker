import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchCalendar, AniListError } from '../lib/anilist';
import { formatLocalTime, groupCalendar } from '../lib/phase2';
import { displayTitle } from '../lib/types';
import { useStore } from '../stores/store';
import { EmptyState, ErrorState } from '../components/ui';
import type { AiringItem } from '../lib/anilist';

export default function CalendarPage() {
  const entries = useStore((s) => s.entries);
  const lang = useStore((s) => s.settings.titleLanguage);
  const [items, setItems] = useState<AiringItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const [nonce, setNonce] = useState(0);

  const watchingIds = useMemo(
    () => new Set(entries.filter((e) => e.status === 'watching').map((e) => e.animeId)),
    [entries],
  );

  const start = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  useEffect(() => {
    let live = true;
    setItems(null); setError(null);
    const from = Math.floor(start.getTime() / 1000);
    const to = from + 7 * 24 * 60 * 60;
    fetchCalendar(from, to)
      .then((r) => live && setItems(r))
      .catch((e) => live && setError(e instanceof AniListError ? e.message : 'Could not load the airing calendar.'));
    return () => { live = false; };
  }, [start, nonce]);

  const visible = useMemo(
    () => (items ?? []).filter((i) => !mineOnly || watchingIds.has(i.anime.id)),
    [items, mineOnly, watchingIds],
  );
  const days = useMemo(() => groupCalendar(visible, start, 7), [visible, start]);
  const mineCount = (items ?? []).filter((i) => watchingIds.has(i.anime.id)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">Airing Calendar</h1>
        <label className="label ml-auto cursor-pointer gap-2">
          <span className="label-text">My shows only{items ? ` (${mineCount})` : ''}</span>
          <input type="checkbox" className="toggle toggle-primary" checked={mineOnly}
            onChange={(e) => setMineOnly(e.target.checked)} />
        </label>
      </div>
      <p className="-mt-3 text-sm opacity-70">
        Next 7 days, times in your local timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).
        Shows on your Watching list are highlighted.
      </p>

      {error && <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />}
      {!items && !error && (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 w-full" />)}</div>
      )}
      {items && mineOnly && mineCount === 0 && (
        <EmptyState title="None of your Watching shows air this week"
          body="Add currently-airing shows to Watching, or turn off “My shows only” to see everything." />
      )}
      {items && days.map((day) => (
        <section key={day.dateKey} className="space-y-2">
          <h2 className="text-lg font-bold">
            {day.label}
            {day.isToday && <span className="badge badge-primary badge-sm ml-2 align-middle">Today</span>}
            <span className="ml-2 text-sm font-normal opacity-50">{day.items.length} episodes</span>
          </h2>
          {day.items.length === 0 ? (
            <p className="text-sm opacity-50">Nothing airing.</p>
          ) : (
            <ul className="divide-y divide-base-300 rounded-box bg-base-200">
              {day.items.map((item) => {
                const mine = watchingIds.has(item.anime.id);
                return (
                  <li key={item.scheduleId}
                    className={`flex items-center gap-3 px-3 py-2 ${mine ? 'bg-primary/10' : ''}`}>
                    <span className="w-20 shrink-0 text-sm tabular-nums opacity-80">{formatLocalTime(item.airingAt)}</span>
                    {item.anime.cover && (
                      <img src={item.anime.cover} alt="" loading="lazy" className="h-12 w-9 shrink-0 rounded object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <Link to={`/anime/${item.anime.id}`} className="block truncate font-medium hover:underline">
                        {displayTitle(item.anime, lang)}
                      </Link>
                      <p className="text-xs opacity-60">
                        Episode {item.episode}
                        {item.anime.format ? ` · ${item.anime.format}` : ''}
                        {item.anime.averageScore != null ? ` · ★ ${(item.anime.averageScore / 10).toFixed(1)}` : ''}
                      </p>
                    </div>
                    {mine && <span className="badge badge-primary badge-sm shrink-0">Watching</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
