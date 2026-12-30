import { Link } from 'react-router-dom';
import { useStore } from '../stores/store';
import { STATUSES, displayTitle } from '../lib/types';
import { dashboardStats } from '../lib/listLogic';
import { formatScore } from '../lib/scores';
import { EmptyState, ProgressControl } from '../components/ui';

export default function DashboardPage() {
  const entries = useStore((s) => s.entries);
  const settings = useStore((s) => s.settings);
  const stats = dashboardStats(entries);
  const watching = entries.filter((e) => e.status === 'watching');
  const topGenres = stats.genreCounts.slice(0, 10);
  const maxGenre = topGenres[0]?.count ?? 1;

  if (!entries.length) return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">Dashboard</h1>
      <EmptyState title="Nothing tracked yet" body="Add a few shows and your stats will show up here." />
    </div>
  );

  const tiles: [string, string][] = [
    ['Total anime', String(stats.total)],
    ['Episodes watched', String(stats.episodesWatched)],
    ['Hours watched', String(stats.hoursWatched)],
    ['Mean score', stats.meanScore == null ? '—' : formatScore(Math.round(stats.meanScore), settings.scoreScale)],
    ['Completed', String(stats.byStatus.completed)],
    ['Completion rate', stats.completionRate == null ? '—' : `${stats.completionRate}%`],
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold">Dashboard</h1>
      <div className="stats stats-vertical w-full bg-base-200 shadow sm:stats-horizontal">
        {tiles.slice(0, 3).map(([label, value]) => (
          <div key={label} className="stat"><div className="stat-title">{label}</div><div className="stat-value">{value}</div></div>
        ))}
      </div>
      <div className="stats stats-vertical w-full bg-base-200 shadow sm:stats-horizontal">
        {tiles.slice(3).map(([label, value]) => (
          <div key={label} className="stat"><div className="stat-title">{label}</div><div className="stat-value">{value}</div></div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">By status</h2>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <Link key={s.id} to="/lists" className="badge badge-lg badge-soft badge-primary">
              {s.label}: {stats.byStatus[s.id]}
            </Link>
          ))}
        </div>
      </section>

      {topGenres.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold">Top genres</h2>
          <div className="space-y-2">
            {topGenres.map((g) => (
              <div key={g.genre} className="flex items-center gap-3 text-sm">
                <span className="w-32 shrink-0">{g.genre}</span>
                <div className="h-4 flex-1 overflow-hidden rounded bg-base-300">
                  <div className="h-full bg-primary" style={{ width: `${(g.count / maxGenre) * 100}%` }} />
                </div>
                <span className="w-8 text-right tabular-nums">{g.count}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {watching.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold">Watching now</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {watching.map((e) => (
              <div key={e.animeId} className="card card-side bg-base-200">
                {e.cover && <figure className="w-16 shrink-0"><img src={e.cover} alt="" className="h-full w-full object-cover" /></figure>}
                <div className="card-body gap-2 p-4">
                  <Link to={`/anime/${e.animeId}`} className="font-semibold leading-tight hover:underline">{displayTitle(e, settings.titleLanguage)}</Link>
                  <ProgressControl entry={e} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
