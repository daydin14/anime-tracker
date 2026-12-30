import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchHome, AniListError, type HomeData } from '../lib/anilist';
import { AnimeRow, SkeletonRow, ErrorState, EmptyState, ProgressControl } from '../components/ui';
import { useStore } from '../stores/store';
import { displayTitle } from '../lib/types';

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const entries = useStore((s) => s.entries);
  const lang = useStore((s) => s.settings.titleLanguage);
  const watching = entries.filter((e) => e.status === 'watching');

  useEffect(() => {
    let live = true;
    setError(null);
    fetchHome().then((d) => live && setData(d)).catch((e) => live && setError(e instanceof AniListError ? e.message : 'Something went wrong loading AniList.'));
    return () => { live = false; };
  }, [nonce]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Discover anime</h1>
        <p className="opacity-70">Search anything, build your lists, track progress — no account, your data stays in this browser.</p>
      </div>
      {watching.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold">Continue watching</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {watching.slice(0, 6).map((e) => (
              <div key={e.animeId} className="card card-side bg-base-200">
                {e.cover && <figure className="w-16 shrink-0"><img src={e.cover} alt="" className="h-full w-full object-cover" /></figure>}
                <div className="card-body gap-2 p-4">
                  <Link to={`/anime/${e.animeId}`} className="font-semibold leading-tight hover:underline">{displayTitle(e, lang)}</Link>
                  <ProgressControl entry={e} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {error && <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />}
      {!data && !error && (<div className="space-y-8">{[0,1,2].map((i) => <SkeletonRow key={i} />)}</div>)}
      {data && (
        <>
          <AnimeRow title="Trending now" items={data.trending} />
          <AnimeRow title={`This season · ${data.seasonLabel}`} items={data.seasonal} />
          <AnimeRow title="All-time popular" items={data.popular} />
          {!data.trending.length && !data.seasonal.length && !data.popular.length &&
            <EmptyState title="Nothing came back from AniList" body="Try the search page, or check back shortly." />}
        </>
      )}
    </div>
  );
}
