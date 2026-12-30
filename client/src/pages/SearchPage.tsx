import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { searchAnime, AniListError, GENRES, FORMATS, SORTS } from '../lib/anilist';
import type { AnimeSummary } from '../lib/types';
import { AnimeCard, SkeletonRow, ErrorState, EmptyState } from '../components/ui';

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [genre, setGenre] = useState(params.get('genre') ?? '');
  const [year, setYear] = useState(params.get('year') ?? '');
  const [format, setFormat] = useState(params.get('format') ?? '');
  const [sort, setSort] = useState(params.get('sort') ?? '');
  const [results, setResults] = useState<AnimeSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const seq = useRef(0);

  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const my = ++seq.current;
      setLoading(true); setError(null);
      searchAnime({ q, genre, year: year ? Number(year) : undefined, format, sort })
        .then((r) => { if (seq.current === my) setResults(r); })
        .catch((e) => { if (seq.current === my) setError(e instanceof AniListError ? e.message : 'Search failed.'); })
        .finally(() => { if (seq.current === my) setLoading(false); });
    }, 450);
    return () => window.clearTimeout(timer.current);
  }, [q, genre, year, format, sort]);

  const syncParams = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  };
  const years = Array.from({ length: 40 }, (_, i) => new Date().getFullYear() + 1 - i);
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">Search</h1>
      <div className="flex flex-wrap gap-2">
        <input className="input input-bordered min-w-52 flex-1" placeholder="Search anime titles…" value={q} autoFocus
          onChange={(e) => { setQ(e.target.value); syncParams({ q: e.target.value }); }} />
        <select className="select select-bordered" value={genre} onChange={(e) => { setGenre(e.target.value); syncParams({ genre: e.target.value }); }} aria-label="Genre">
          <option value="">Any genre</option>{GENRES.map((g) => <option key={g}>{g}</option>)}
        </select>
        <select className="select select-bordered" value={year} onChange={(e) => { setYear(e.target.value); syncParams({ year: e.target.value }); }} aria-label="Year">
          <option value="">Any year</option>{years.map((y) => <option key={y}>{y}</option>)}
        </select>
        <select className="select select-bordered" value={format} onChange={(e) => { setFormat(e.target.value); syncParams({ format: e.target.value }); }} aria-label="Format">
          <option value="">Any format</option>{FORMATS.map((f) => <option key={f}>{f}</option>)}
        </select>
        <select className="select select-bordered" value={sort} onChange={(e) => { setSort(e.target.value); syncParams({ sort: e.target.value }); }} aria-label="Sort">
          <option value="">Default sort</option>{SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      {error && <ErrorState message={error} />}
      {loading && !results && <SkeletonRow />}
      {results && results.length === 0 && !loading &&
        <EmptyState title="No matches" body="Try a different title or loosen the filters." />}
      {results && results.length > 0 && (
        <div className={`flex flex-wrap gap-4 ${loading ? 'opacity-60' : ''}`}>
          {results.map((a) => <AnimeCard key={a.id} anime={a} />)}
        </div>
      )}
    </div>
  );
}
