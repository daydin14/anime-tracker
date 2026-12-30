import type { AnimeDetail, AnimeSummary } from './types';
import { cacheGet, cacheSet } from './storage';

/**
 * AniList GraphQL, called directly from the browser (no key, CORS open).
 * Responses are cached in localStorage with a TTL to stay well under the
 * rate limit (~30-90 req/min per IP). Personal-use tracker; data from AniList.
 */
const ENDPOINT = 'https://graphql.anilist.co';
const TTL_HOME = 30 * 60 * 1000;
const TTL_SEARCH = 10 * 60 * 1000;
const TTL_DETAIL = 6 * 60 * 60 * 1000;

export class AniListError extends Error {
  constructor(message: string, public kind: 'rate-limit' | 'network' | 'api') {
    super(message);
  }
}

const MEDIA_FIELDS = `
  id
  title { romaji english }
  coverImage { large extraLarge }
  bannerImage
  format status episodes duration season seasonYear
  genres averageScore popularity
`;

interface RawMedia {
  id: number;
  title?: { romaji?: string | null; english?: string | null } | null;
  coverImage?: { large?: string | null; extraLarge?: string | null } | null;
  bannerImage?: string | null;
  format?: string | null;
  status?: string | null;
  episodes?: number | null;
  duration?: number | null;
  season?: string | null;
  seasonYear?: number | null;
  genres?: (string | null)[] | null;
  averageScore?: number | null;
  popularity?: number | null;
}

export function parseMedia(raw: RawMedia): AnimeSummary {
  return {
    id: raw.id,
    titleRomaji: raw.title?.romaji ?? 'Unknown title',
    titleEnglish: raw.title?.english ?? null,
    cover: raw.coverImage?.extraLarge ?? raw.coverImage?.large ?? null,
    banner: raw.bannerImage ?? null,
    format: raw.format ?? null,
    status: raw.status ?? null,
    episodes: raw.episodes ?? null,
    duration: raw.duration ?? null,
    season: raw.season ?? null,
    seasonYear: raw.seasonYear ?? null,
    genres: (raw.genres ?? []).filter((g): g is string => !!g),
    averageScore: raw.averageScore ?? null,
    popularity: raw.popularity ?? null,
  };
}

export function parseMediaList(raw: unknown): AnimeSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((m): m is RawMedia => !!m && typeof (m as RawMedia).id === 'number').map(parseMedia);
}

export function stripHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .trim() || null;
}

async function query<T>(cacheKey: string, ttl: number, gql: string, variables: Record<string, unknown>): Promise<T> {
  const cached = cacheGet<T>(cacheKey);
  if (cached) return cached;
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: gql, variables }),
    });
  } catch {
    throw new AniListError('Could not reach AniList. Check your connection and try again.', 'network');
  }
  if (res.status === 429) {
    throw new AniListError('AniList rate limit hit. Wait a minute and try again — cached pages still work.', 'rate-limit');
  }
  if (!res.ok) throw new AniListError(`AniList returned ${res.status}. Try again shortly.`, 'api');
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (json.errors?.length || !json.data) {
    throw new AniListError(json.errors?.[0]?.message ?? 'AniList returned no data.', 'api');
  }
  cacheSet(cacheKey, json.data, ttl);
  return json.data;
}

export function currentSeason(date = new Date()): { season: string; year: number } {
  const m = date.getMonth();
  const season = m < 2 || m === 11 ? 'WINTER' : m < 5 ? 'SPRING' : m < 8 ? 'SUMMER' : 'FALL';
  return { season, year: m === 11 ? date.getFullYear() + 1 : date.getFullYear() };
}

export interface HomeData { trending: AnimeSummary[]; seasonal: AnimeSummary[]; popular: AnimeSummary[]; seasonLabel: string }

export async function fetchHome(): Promise<HomeData> {
  const { season, year } = currentSeason();
  const gql = `query ($season: MediaSeason, $year: Int) {
    trending: Page(page: 1, perPage: 18) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
    seasonal: Page(page: 1, perPage: 18) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
    popular: Page(page: 1, perPage: 18) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
  }`;
  const data = await query<Record<string, { media: unknown }>>(`home:${season}:${year}`, TTL_HOME, gql, { season, year });
  return {
    trending: parseMediaList(data.trending?.media),
    seasonal: parseMediaList(data.seasonal?.media),
    popular: parseMediaList(data.popular?.media),
    seasonLabel: `${season.charAt(0) + season.slice(1).toLowerCase()} ${year}`,
  };
}

export interface SearchFilters {
  q?: string;
  genre?: string;
  year?: number;
  format?: string;
  sort?: string;
}

export const GENRES = ['Action','Adventure','Comedy','Drama','Fantasy','Horror','Mecha','Music','Mystery','Psychological','Romance','Sci-Fi','Slice of Life','Sports','Supernatural','Thriller'];
export const FORMATS = ['TV','MOVIE','OVA','ONA','SPECIAL','TV_SHORT'];
export const SORTS: { id: string; label: string }[] = [
  { id: 'SEARCH_MATCH', label: 'Best match' },
  { id: 'POPULARITY_DESC', label: 'Most popular' },
  { id: 'SCORE_DESC', label: 'Highest score' },
  { id: 'TRENDING_DESC', label: 'Trending' },
  { id: 'START_DATE_DESC', label: 'Newest' },
  { id: 'START_DATE', label: 'Oldest' },
];

export async function searchAnime(f: SearchFilters): Promise<AnimeSummary[]> {
  const gql = `query ($search: String, $genre: String, $year: Int, $format: MediaFormat, $sort: [MediaSort]) {
    Page(page: 1, perPage: 30) {
      media(type: ANIME, search: $search, genre: $genre, seasonYear: $year, format: $format, sort: $sort, isAdult: false) { ${MEDIA_FIELDS} }
    }
  }`;
  const variables: Record<string, unknown> = {
    search: f.q?.trim() || null,
    genre: f.genre || null,
    year: f.year || null,
    format: f.format || null,
    sort: [f.sort || (f.q ? 'SEARCH_MATCH' : 'POPULARITY_DESC')],
  };
  const key = 'search:' + JSON.stringify(variables);
  const data = await query<{ Page: { media: unknown } }>(key, TTL_SEARCH, gql, variables);
  return parseMediaList(data.Page?.media);
}

export async function fetchDetail(id: number): Promise<AnimeDetail> {
  const gql = `query ($id: Int) {
    Media(id: $id, type: ANIME) {
      ${MEDIA_FIELDS}
      description(asHtml: false)
      startDate { year month day }
      endDate { year month day }
      trailer { id site }
      studios(isMain: true) { nodes { name } }
      nextAiringEpisode { episode airingAt }
      characters(sort: ROLE, perPage: 12) { edges { role node { name { full } image { medium } } } }
      staff(perPage: 8) { edges { role node { name { full } } } }
      relations { edges { relationType node { ${MEDIA_FIELDS} type } } }
    }
  }`;
  const data = await query<{ Media: Record<string, unknown> }>(`detail:${id}`, TTL_DETAIL, gql, { id });
  return parseDetail(data.Media);
}

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {});
const fmtDate = (v: unknown): string | null => {
  const d = asObj(v);
  if (!d.year) return null;
  return [d.year, d.month, d.day].filter(Boolean).map((n) => String(n).padStart(2, '0')).join('-');
};

export function parseDetail(raw: Obj): AnimeDetail {
  const base = parseMedia(raw as unknown as RawMedia);
  const trailer = asObj(raw.trailer);
  const studios = asObj(raw.studios);
  const chars = asObj(raw.characters);
  const staff = asObj(raw.staff);
  const relations = asObj(raw.relations);
  const next = asObj(raw.nextAiringEpisode);
  return {
    ...base,
    description: stripHtml(typeof raw.description === 'string' ? raw.description : null),
    trailerId: typeof trailer.id === 'string' ? trailer.id : null,
    trailerSite: typeof trailer.site === 'string' ? trailer.site : null,
    studios: Array.isArray(studios.nodes)
      ? studios.nodes.map((n) => asObj(n).name).filter((n): n is string => typeof n === 'string')
      : [],
    characters: Array.isArray(chars.edges)
      ? chars.edges.map((e) => {
          const edge = asObj(e); const node = asObj(edge.node);
          return {
            name: String(asObj(node.name).full ?? 'Unknown'),
            image: typeof asObj(node.image).medium === 'string' ? (asObj(node.image).medium as string) : null,
            role: typeof edge.role === 'string' ? edge.role : null,
          };
        })
      : [],
    staff: Array.isArray(staff.edges)
      ? staff.edges.map((e) => {
          const edge = asObj(e);
          return { name: String(asObj(asObj(edge.node).name).full ?? 'Unknown'), role: typeof edge.role === 'string' ? edge.role : null };
        })
      : [],
    relations: Array.isArray(relations.edges)
      ? relations.edges
          .filter((e) => asObj(asObj(e).node).type === 'ANIME')
          .map((e) => ({ ...parseMedia(asObj(e).node as RawMedia), relationType: String(asObj(e).relationType ?? '') }))
      : [],
    nextAiring: next.episode ? { episode: Number(next.episode), airingAt: Number(next.airingAt) } : null,
    startDate: fmtDate(raw.startDate),
    endDate: fmtDate(raw.endDate),
  };
}
