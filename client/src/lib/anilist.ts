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
const TTL_CALENDAR = 60 * 60 * 1000;
const TTL_SEASONAL = 60 * 60 * 1000;
const TTL_LOOKUP = 30 * 24 * 60 * 60 * 1000;

export class AniListError extends Error {
  constructor(message: string, public kind: 'rate-limit' | 'network' | 'api') {
    super(message);
  }
}

const MEDIA_FIELDS = `
  id idMal
  studios(isMain: true) { nodes { name } }
  title { romaji english }
  coverImage { large extraLarge }
  bannerImage
  format status episodes duration season seasonYear
  genres averageScore popularity
`;

interface RawMedia {
  id: number;
  idMal?: number | null;
  studios?: { nodes?: ({ name?: string | null } | null)[] | null } | null;
  isAdult?: boolean | null;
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
    idMal: raw.idMal ?? null,
    studios: (raw.studios?.nodes ?? []).map((n) => n?.name).filter((n): n is string => !!n),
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

/** Bumped so cached empty results from the old null-filter query are ignored. */
export const SEARCH_CACHE_PREFIX = 'search:v2:';

export interface SearchRequest {
  gql: string;
  variables: Record<string, unknown>;
}

/**
 * Build the AniList search query so only filters that are actually set are
 * declared and passed. AniList treats `format: null` as a real filter (empty
 * results) and rejects declared-but-unused variables with HTTP 400.
 */
export function buildSearchRequest(f: SearchFilters): SearchRequest {
  const search = f.q?.trim() || '';
  const genre = f.genre?.trim() || '';
  const year = typeof f.year === 'number' && Number.isFinite(f.year) && f.year > 0 ? f.year : undefined;
  const format = f.format?.trim() || '';
  const sort = f.sort || (search ? 'SEARCH_MATCH' : 'POPULARITY_DESC');

  const decls: string[] = [];
  const args: string[] = ['type: ANIME', 'isAdult: false'];
  const variables: Record<string, unknown> = {};

  if (search) {
    decls.push('$search: String');
    args.push('search: $search');
    variables.search = search;
  }
  if (genre) {
    decls.push('$genre: String');
    args.push('genre: $genre');
    variables.genre = genre;
  }
  if (year != null) {
    decls.push('$year: Int');
    args.push('seasonYear: $year');
    variables.year = year;
  }
  if (format) {
    decls.push('$format: MediaFormat');
    args.push('format: $format');
    variables.format = format;
  }
  decls.push('$sort: [MediaSort]');
  args.push('sort: $sort');
  variables.sort = [sort];

  const gql = `query (${decls.join(', ')}) {
    Page(page: 1, perPage: 30) {
      media(${args.join(', ')}) { ${MEDIA_FIELDS} }
    }
  }`;
  return { gql, variables };
}

export function searchCacheKey(variables: Record<string, unknown>): string {
  return SEARCH_CACHE_PREFIX + JSON.stringify(variables);
}

export async function searchAnime(f: SearchFilters): Promise<AnimeSummary[]> {
  const { gql, variables } = buildSearchRequest(f);
  const data = await query<{ Page: { media: unknown } }>(searchCacheKey(variables), TTL_SEARCH, gql, variables);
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
  const chars = asObj(raw.characters);
  const staff = asObj(raw.staff);
  const relations = asObj(raw.relations);
  const next = asObj(raw.nextAiringEpisode);
  return {
    ...base,
    description: stripHtml(typeof raw.description === 'string' ? raw.description : null),
    trailerId: typeof trailer.id === 'string' ? trailer.id : null,
    trailerSite: typeof trailer.site === 'string' ? trailer.site : null,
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

/* ---------------- Phase 2: calendar, seasonal, id lookups ---------------- */

export interface AiringItem {
  scheduleId: number;
  episode: number;
  /** Unix seconds. */
  airingAt: number;
  anime: AnimeSummary;
}

interface RawSchedule {
  id: number;
  episode: number;
  airingAt: number;
  media?: (RawMedia & { isAdult?: boolean | null }) | null;
}

export function parseAiringSchedules(raw: unknown): AiringItem[] {
  if (!Array.isArray(raw)) return [];
  const out: AiringItem[] = [];
  for (const r of raw as RawSchedule[]) {
    if (!r || typeof r.airingAt !== 'number' || !r.media || typeof r.media.id !== 'number') continue;
    if (r.media.isAdult) continue;
    out.push({ scheduleId: r.id, episode: r.episode, airingAt: r.airingAt, anime: parseMedia(r.media) });
  }
  return out.sort((a, b) => a.airingAt - b.airingAt);
}

/**
 * Airing schedules for [startSec, endSec]. AniList caps perPage at 50 and a
 * busy week has far more, so page sequentially (max 6 pages = 300 entries),
 * cached as one bundle for an hour.
 */
export async function fetchCalendar(startSec: number, endSec: number): Promise<AiringItem[]> {
  const cacheKey = `calendar:${startSec}:${endSec}`;
  const cached = cacheGet<AiringItem[]>(cacheKey);
  if (cached) return cached;
  const gql = `query ($page: Int, $from: Int, $to: Int) {
    Page(page: $page, perPage: 50) {
      pageInfo { hasNextPage }
      airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
        id episode airingAt
        media { ${MEDIA_FIELDS} isAdult }
      }
    }
  }`;
  const all: AiringItem[] = [];
  for (let page = 1; page <= 6; page++) {
    const data = await query<{ Page: { pageInfo?: { hasNextPage?: boolean }; airingSchedules?: unknown } }>(
      `${cacheKey}:p${page}`, TTL_CALENDAR, gql, { page, from: startSec, to: endSec });
    all.push(...parseAiringSchedules(data.Page?.airingSchedules));
    if (!data.Page?.pageInfo?.hasNextPage) break;
  }
  const deduped = [...new Map(all.map((i) => [i.scheduleId, i])).values()].sort((a, b) => a.airingAt - b.airingAt);
  cacheSet(cacheKey, deduped, TTL_CALENDAR);
  return deduped;
}

export const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
export type Season = (typeof SEASONS)[number];

export function seasonLabel(season: string, year: number): string {
  return `${season.charAt(0) + season.slice(1).toLowerCase()} ${year}`;
}

/** Shift a season by +/- steps (for prev/next navigation). */
export function shiftSeason(season: string, year: number, steps: number): { season: Season; year: number } {
  const idx = SEASONS.indexOf(season as Season);
  const total = (idx < 0 ? 0 : idx) + steps;
  const y = year + Math.floor(total / 4);
  return { season: SEASONS[((total % 4) + 4) % 4], year: y };
}

export type SeasonalSort = 'popularity' | 'score' | 'title';

/** Client-side shaping: dedupe, optional format filter, sort. Pure/testable. */
export function shapeSeasonal(items: AnimeSummary[], sort: SeasonalSort, format = ''): AnimeSummary[] {
  const deduped = [...new Map(items.map((a) => [a.id, a])).values()];
  const filtered = format ? deduped.filter((a) => a.format === format) : deduped;
  const by = {
    popularity: (a: AnimeSummary, b: AnimeSummary) => (b.popularity ?? 0) - (a.popularity ?? 0),
    score: (a: AnimeSummary, b: AnimeSummary) => (b.averageScore ?? -1) - (a.averageScore ?? -1),
    title: (a: AnimeSummary, b: AnimeSummary) => a.titleRomaji.localeCompare(b.titleRomaji),
  }[sort];
  return [...filtered].sort(by);
}

export async function fetchSeasonal(season: string, year: number): Promise<AnimeSummary[]> {
  const gql = `query ($season: MediaSeason, $year: Int) {
    Page(page: 1, perPage: 50) {
      media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} }
    }
  }`;
  const data = await query<{ Page: { media: unknown } }>(`seasonal:${season}:${year}`, TTL_SEASONAL, gql, { season, year });
  return parseMediaList(data.Page?.media);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Batch-resolve media by AniList ids or MAL ids (50 per request, sequential
 * with a pause between chunks to respect the rate limit). Used by import.
 */
export async function lookupMedia(
  kind: 'anilist' | 'mal',
  ids: number[],
  onProgress?: (done: number, total: number) => void,
): Promise<AnimeSummary[]> {
  const unique = [...new Set(ids.filter((n) => Number.isFinite(n) && n > 0))];
  const arg = kind === 'mal' ? 'idMal_in' : 'id_in';
  const out: AnimeSummary[] = [];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const gql = `query ($ids: [Int]) {
      Page(page: 1, perPage: 50) { media(type: ANIME, ${arg}: $ids) { ${MEDIA_FIELDS} } }
    }`;
    const data = await query<{ Page: { media: unknown } }>(
      `lookup:${kind}:${chunk.join(',')}`, TTL_LOOKUP, gql, { ids: chunk });
    out.push(...parseMediaList(data.Page?.media));
    onProgress?.(Math.min(i + 50, unique.length), unique.length);
    if (i + 50 < unique.length) await sleep(800);
  }
  return out;
}
