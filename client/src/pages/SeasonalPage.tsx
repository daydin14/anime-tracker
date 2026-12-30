import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  fetchSeasonal, currentSeason, seasonLabel, shiftSeason, shapeSeasonal,
  AniListError, FORMATS, SEASONS,
} from '../lib/anilist';
import type { SeasonalSort } from '../lib/anilist';
import type { AnimeSummary } from '../lib/types';
import { AnimeCard, EmptyState, ErrorState, SkeletonRow } from '../components/ui';

export default function SeasonalPage() {
  const [params, setParams] = useSearchParams();
  const fallback = currentSeason();
  const season = (SEASONS as readonly string[]).includes(params.get('season') ?? '')
    ? (params.get('season') as string) : fallback.season;
  const year = Number(params.get('year')) || fallback.year;
  const sort = (['popularity', 'score', 'title'].includes(params.get('sort') ?? '')
    ? params.get('sort') : 'popularity') as SeasonalSort;
  const format = params.get('format') ?? '';

  const [items, setItems] = useState<AnimeSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let live = true;
    setItems(null); setError(null);
    fetchSeasonal(season, year)
      .then((r) => live && setItems(r))
      .catch((e) => live && setError(e instanceof AniListError ? e.message : 'Could not load this season.'));
    return () => { live = false; };
  }, [season, year, nonce]);

  const visible = useMemo(
    () => (items ? shapeSeasonal(items, sort, format) : []),
    [items, sort, format],
  );

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v); else next.delete(k);
    }
    setParams(next);
  };
  const step = (n: number) => {
    const s = shiftSeason(season, year, n);
    update({ season: s.season, year: String(s.year) });
  };
  const years = Array.from({ length: 45 }, (_, i) => new Date().getFullYear() + 2 - i);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">{seasonLabel(season, year)}</h1>
        <div className="join ml-auto">
          <button className="btn btn-sm join-item" onClick={() => step(-1)} aria-label="Previous season">← Prev</button>
          <button className="btn btn-sm join-item" onClick={() => step(1)} aria-label="Next season">Next →</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <select className="select select-bordered" value={season} aria-label="Season"
          onChange={(e) => update({ season: e.target.value })}>
          {SEASONS.map((s) => <option key={s} value={s}>{seasonLabel(s, year).split(' ')[0]}</option>)}
        </select>
        <select className="select select-bordered" value={year} aria-label="Year"
          onChange={(e) => update({ year: e.target.value })}>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select className="select select-bordered" value={sort} aria-label="Sort"
          onChange={(e) => update({ sort: e.target.value })}>
          <option value="popularity">Most popular</option>
          <option value="score">Highest score</option>
          <option value="title">Title A–Z</option>
        </select>
        <select className="select select-bordered" value={format} aria-label="Format"
          onChange={(e) => update({ format: e.target.value })}>
          <option value="">Any format</option>
          {FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />}
      {!items && !error && <SkeletonRow />}
      {items && visible.length === 0 && (
        <EmptyState title="Nothing here" body="No anime matched this season and format." />
      )}
      {visible.length > 0 && (
        <>
          <p className="text-sm opacity-60">Top {visible.length} of {seasonLabel(season, year)} by {sort === 'score' ? 'score' : sort === 'title' ? 'title' : 'popularity'}.</p>
          <div className="flex flex-wrap gap-4">
            {visible.map((a) => <AnimeCard key={a.id} anime={a} />)}
          </div>
        </>
      )}
    </div>
  );
}
