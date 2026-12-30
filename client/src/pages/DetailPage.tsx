import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchDetail, AniListError } from '../lib/anilist';
import type { AnimeDetail } from '../lib/types';
import { displayTitle } from '../lib/types';
import { useStore } from '../stores/store';
import { EntryEditor } from '../components/EntryEditor';
import { AnimeCard, ErrorState } from '../components/ui';

export default function DetailPage() {
  const { id } = useParams();
  const animeId = Number(id);
  const lang = useStore((s) => s.settings.titleLanguage);
  const [anime, setAnime] = useState<AnimeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let live = true;
    setAnime(null); setError(null);
    fetchDetail(animeId).then((d) => live && setAnime(d))
      .catch((e) => live && setError(e instanceof AniListError ? e.message : 'Could not load this anime.'));
    return () => { live = false; };
  }, [animeId, nonce]);

  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!anime) return (
    <div className="flex gap-5"><div className="skeleton aspect-[2/3] w-44 shrink-0" />
      <div className="flex-1 space-y-3"><div className="skeleton h-8 w-2/3" /><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-5/6" /></div></div>
  );

  const title = displayTitle(anime, lang);
  const other = lang === 'english' ? anime.titleRomaji : anime.titleEnglish;
  return (
    <div className="space-y-6">
      {anime.banner && <img src={anime.banner} alt="" className="-mx-4 h-40 w-[calc(100%+2rem)] max-w-none object-cover sm:mx-0 sm:w-full sm:rounded-box sm:h-56" />}
      <div className="flex flex-col gap-5 sm:flex-row">
        {anime.cover && <img src={anime.cover} alt="" className="w-40 shrink-0 self-start rounded-box sm:w-52" />}
        <div className="min-w-0 space-y-3">
          <div>
            <h1 className="text-3xl font-bold leading-tight">{title}</h1>
            {other && other !== title && <p className="opacity-60">{other}</p>}
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            {anime.averageScore != null && <span className="badge badge-secondary badge-soft">AniList ★ {(anime.averageScore / 10).toFixed(1)}</span>}
            {[anime.format, anime.status, anime.episodes ? `${anime.episodes} episodes` : null,
              anime.duration ? `${anime.duration} min/ep` : null,
              anime.season && anime.seasonYear ? `${anime.season} ${anime.seasonYear}` : anime.seasonYear,
              anime.studios.join(', ') || null].filter(Boolean).map((v, i) =>
              <span key={i} className="badge badge-ghost">{v}</span>)}
          </div>
          {anime.nextAiring && (
            <p className="text-sm">Episode {anime.nextAiring.episode} airs {new Date(anime.nextAiring.airingAt * 1000).toLocaleString()}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {anime.genres.map((g) => <Link key={g} to={`/search?genre=${encodeURIComponent(g)}`} className="badge badge-outline">{g}</Link>)}
          </div>
          {anime.description && <p className="whitespace-pre-line leading-relaxed opacity-90">{anime.description}</p>}
          {(anime.startDate || anime.endDate) &&
            <p className="text-sm opacity-60">{anime.startDate ?? '?'} → {anime.endDate ?? 'present'}</p>}
        </div>
      </div>

      <EntryEditor anime={anime} />

      {anime.trailerSite === 'youtube' && anime.trailerId && (
        <section className="space-y-2">
          <h2 className="text-xl font-bold">Trailer</h2>
          <div className="aspect-video w-full overflow-hidden rounded-box">
            <iframe title="Trailer" className="h-full w-full" loading="lazy" allowFullScreen
              src={`https://www.youtube-nocookie.com/embed/${anime.trailerId}`} />
          </div>
        </section>
      )}

      {anime.characters.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold">Characters</h2>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
            {anime.characters.map((c, i) => (
              <div key={i} className="w-24 shrink-0 text-center">
                {c.image ? <img src={c.image} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-box object-cover" />
                  : <div className="flex aspect-[3/4] w-full items-center justify-center rounded-box bg-base-300">?</div>}
                <p className="mt-1 line-clamp-2 text-xs font-medium">{c.name}</p>
                {c.role && <p className="text-xs capitalize opacity-50">{c.role.toLowerCase()}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {anime.staff.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-bold">Staff</h2>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {anime.staff.map((s, i) => <li key={i}><span className="font-medium">{s.name}</span>{s.role && <span className="opacity-60"> — {s.role}</span>}</li>)}
          </ul>
        </section>
      )}

      {anime.relations.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold">Related</h2>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
            {anime.relations.map((r) => (
              <div key={r.id} className="shrink-0">
                <AnimeCard anime={r} />
                <p className="mt-1 text-xs capitalize opacity-50">{r.relationType.replace(/_/g, ' ').toLowerCase()}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
