import type { AiringItem } from './anilist';
import { entryFromAnime } from './listLogic';
import type { AnimeSummary, ListEntry, ListStatus } from './types';

/* ---------------- Airing calendar grouping (local timezone) ---------------- */

export interface CalendarDay {
  /** Local YYYY-MM-DD. */
  dateKey: string;
  label: string;
  isToday: boolean;
  items: AiringItem[];
}

export function localDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Group airing items into `days` consecutive local days starting at
 * `start` (local midnight). Items outside the window are dropped.
 * All day boundaries are the viewer's local timezone.
 */
export function groupCalendar(items: AiringItem[], start: Date, days = 7, now = new Date()): CalendarDay[] {
  const buckets: CalendarDay[] = [];
  const byKey = new Map<string, CalendarDay>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = localDateKey(d);
    const day: CalendarDay = {
      dateKey: key,
      label: d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }),
      isToday: key === localDateKey(now),
      items: [],
    };
    buckets.push(day);
    byKey.set(key, day);
  }
  for (const item of items) {
    const key = localDateKey(new Date(item.airingAt * 1000));
    byKey.get(key)?.items.push(item);
  }
  for (const day of buckets) day.items.sort((a, b) => a.airingAt - b.airingAt);
  return buckets;
}

export function formatLocalTime(airingAtSec: number): string {
  return new Date(airingAtSec * 1000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/* ---------------- Deep stats ---------------- */

export interface DeepStats {
  /** 10 buckets: 1-10, 11-20, ..., 91-100 (canonical scores). */
  scoreHistogram: { label: string; count: number }[];
  scoredCount: number;
  formatCounts: { label: string; count: number }[];
  studioCounts: { label: string; count: number }[];
  /** Entries with no studio data (added before Phase 2 / unknown). */
  studioUnknown: number;
  decadeCounts: { label: string; count: number }[];
  genreCompletion: { genre: string; total: number; completed: number; rate: number }[];
}

const topCounts = (m: Map<string, number>, limit = 10) =>
  [...m.entries()].map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, limit);

export function deepStats(entries: ListEntry[]): DeepStats {
  const histogram = Array.from({ length: 10 }, (_, i) => ({
    label: `${i * 10 + 1}–${i * 10 + 10}`, count: 0,
  }));
  let scored = 0;
  const formats = new Map<string, number>();
  const studios = new Map<string, number>();
  let studioUnknown = 0;
  const decades = new Map<string, number>();
  const genreTotal = new Map<string, number>();
  const genreDone = new Map<string, number>();

  for (const e of entries) {
    if (e.score != null && e.score > 0) {
      scored++;
      histogram[Math.min(9, Math.floor((e.score - 1) / 10))].count++;
    }
    if (e.format) formats.set(e.format, (formats.get(e.format) ?? 0) + 1);
    if (e.studios?.length) for (const s of e.studios) studios.set(s, (studios.get(s) ?? 0) + 1);
    else studioUnknown++;
    if (e.seasonYear) {
      const label = `${Math.floor(e.seasonYear / 10) * 10}s`;
      decades.set(label, (decades.get(label) ?? 0) + 1);
    }
    for (const g of e.genres) {
      genreTotal.set(g, (genreTotal.get(g) ?? 0) + 1);
      if (e.status === 'completed') genreDone.set(g, (genreDone.get(g) ?? 0) + 1);
    }
  }
  return {
    scoreHistogram: histogram,
    scoredCount: scored,
    formatCounts: topCounts(formats),
    studioCounts: topCounts(studios),
    studioUnknown,
    decadeCounts: [...decades.entries()].map(([label, count]) => ({ label, count }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    genreCompletion: [...genreTotal.entries()]
      .map(([genre, total]) => {
        const completed = genreDone.get(genre) ?? 0;
        return { genre, total, completed, rate: Math.round((completed / total) * 100) };
      })
      .sort((a, b) => b.total - a.total || a.genre.localeCompare(b.genre))
      .slice(0, 10),
  };
}

/* ---------------- Import: MAL XML / AniList JSON / CSV ---------------- */

export interface ImportedRaw {
  anilistId: number | null;
  malId: number | null;
  title: string;
  status: ListStatus;
  progress: number;
  /** Canonical 0-100, null = unrated. */
  score: number | null;
  notes: string;
  startedAt: string | null;
  finishedAt: string | null;
  rewatchCount: number;
  /** Metadata snapshot when the source file carried it (AniList JSON). */
  media: AnimeSummary | null;
}

const MAL_STATUS: Record<string, ListStatus> = {
  watching: 'watching', completed: 'completed', 'plan to watch': 'plan',
  'on-hold': 'onhold', 'on hold': 'onhold', dropped: 'dropped',
};
const ANILIST_STATUS: Record<string, ListStatus> = {
  current: 'watching', repeating: 'watching', completed: 'completed',
  planning: 'plan', paused: 'onhold', dropped: 'dropped',
  watching: 'watching', plan: 'plan', onhold: 'onhold',
};

function xmlField(block: string, tag: string): string | null {
  const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  if (!m) return null;
  return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim() || null;
}
const xmlDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !v.startsWith('0000') ? v : null);
const toInt = (v: string | null) => {
  const n = v == null ? NaN : parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
};

/** Parse a MyAnimeList XML export (animelist.xml). Pure, no DOM needed. */
export function parseMalXml(text: string): ImportedRaw[] {
  const out: ImportedRaw[] = [];
  for (const m of text.matchAll(/<anime>([\s\S]*?)<\/anime>/g)) {
    const b = m[1];
    const malId = toInt(xmlField(b, 'series_animedb_id'));
    const title = xmlField(b, 'series_title');
    if (!malId || !title) continue;
    const malScore = toInt(xmlField(b, 'my_score')) ?? 0; // MAL: 0-10, 0 = unrated
    out.push({
      anilistId: null,
      malId,
      title,
      status: MAL_STATUS[(xmlField(b, 'my_status') ?? '').toLowerCase()] ?? 'plan',
      progress: toInt(xmlField(b, 'my_watched_episodes')) ?? 0,
      score: malScore > 0 ? malScore * 10 : null,
      notes: xmlField(b, 'my_comments') ?? '',
      startedAt: xmlDate(xmlField(b, 'my_start_date')),
      finishedAt: xmlDate(xmlField(b, 'my_finish_date')),
      rewatchCount: toInt(xmlField(b, 'my_times_watched')) ?? 0,
      media: null,
    });
  }
  return out;
}

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {});
const asNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * AniList score formats vary by account (100 / 10-decimal / 10 / 5-star).
 * Heuristic: >10 is already 0-100; 0<score<=10 is treated as 10-point.
 * 5-star exports therefore land low — noted in the import UI copy.
 */
export function normalizeImportedScore(score: number | null): number | null {
  if (score == null || score <= 0) return null;
  return Math.min(100, Math.round(score > 10 ? score : score * 10));
}

function anilistEntry(raw: Obj): ImportedRaw | null {
  const media = asObj(raw.media);
  const mediaId = asNum(raw.mediaId) ?? asNum(media.id);
  const titleObj = asObj(media.title);
  const title = (typeof titleObj.english === 'string' && titleObj.english)
    || (typeof titleObj.romaji === 'string' && titleObj.romaji)
    || (typeof raw.title === 'string' ? raw.title : null);
  if (!mediaId && !title) return null;
  const started = asObj(raw.startedAt);
  const completed = asObj(raw.completedAt);
  const fmt = (d: Obj) => (d.year ? [d.year, d.month, d.day].filter(Boolean).map((n) => String(n).padStart(2, '0')).join('-') : null);
  return {
    anilistId: mediaId,
    malId: asNum(media.idMal),
    title: title ?? `AniList #${mediaId}`,
    status: ANILIST_STATUS[String(raw.status ?? '').toLowerCase()] ?? 'plan',
    progress: asNum(raw.progress) ?? 0,
    score: normalizeImportedScore(asNum(raw.score)),
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    startedAt: fmt(started),
    finishedAt: fmt(completed),
    rewatchCount: asNum(raw.repeat) ?? 0,
    media: null, // resolved via lookup so snapshots are complete/current
  };
}

/**
 * Parse AniList JSON exports in their common shapes: a bare entry array,
 * { lists: [{ entries }] }, or a MediaListCollection GraphQL response.
 * Returns null when the shape is not recognized as AniList data.
 */
export function parseAniListJson(parsed: unknown): ImportedRaw[] | null {
  const collect = (lists: unknown): ImportedRaw[] | null => {
    if (!Array.isArray(lists)) return null;
    const out: ImportedRaw[] = [];
    for (const list of lists) {
      const entries = asObj(list).entries;
      if (!Array.isArray(entries)) continue;
      for (const e of entries) {
        const r = anilistEntry(asObj(e));
        if (r) out.push(r);
      }
    }
    return out.length ? out : null;
  };
  if (Array.isArray(parsed)) {
    const out = parsed.map((e) => anilistEntry(asObj(e))).filter((r): r is ImportedRaw => !!r);
    return out.length ? out : null;
  }
  const root = asObj(parsed);
  return collect(root.lists)
    ?? collect(asObj(asObj(root.data).MediaListCollection).lists)
    ?? collect(asObj(root.MediaListCollection).lists);
}

/** Parse this app's CSV export (also tolerant of similar headers). */
export function parseCsvImport(text: string): ImportedRaw[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim());
  const col = (name: string) => head.indexOf(name);
  const iId = col('animeId'), iTitle = col('titleRomaji'), iStatus = col('status');
  if (iId < 0 || iTitle < 0) return [];
  const get = (row: string[], name: string) => {
    const i = col(name);
    return i >= 0 ? row[i]?.trim() || null : null;
  };
  const out: ImportedRaw[] = [];
  for (const row of rows.slice(1)) {
    const id = toInt(row[iId] ?? null);
    if (!id) continue;
    out.push({
      anilistId: id,
      malId: null,
      title: row[iTitle] || `AniList #${id}`,
      status: ANILIST_STATUS[(iStatus >= 0 ? row[iStatus] : '').toLowerCase()] ?? 'plan',
      progress: toInt(get(row, 'progress')) ?? 0,
      score: normalizeImportedScore(toInt(get(row, 'score100'))),
      notes: get(row, 'notes') ?? '',
      startedAt: xmlDate(get(row, 'startedAt')),
      finishedAt: xmlDate(get(row, 'finishedAt')),
      rewatchCount: toInt(get(row, 'rewatchCount')) ?? 0,
      media: null,
    });
  }
  return out;
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

export interface ImportResult {
  entries: ListEntry[];
  unresolved: ImportedRaw[];
  duplicatesSkipped: number;
}

/**
 * Turn raw imported rows into list entries using resolved media snapshots.
 * Rows whose AniList/MAL id could not be resolved are reported, not dropped
 * silently. Duplicate ids within the file: first wins.
 */
export function buildImportedEntries(raw: ImportedRaw[], resolved: AnimeSummary[]): ImportResult {
  const byAnilist = new Map(resolved.map((m) => [m.id, m]));
  const byMal = new Map(resolved.filter((m) => m.idMal).map((m) => [m.idMal as number, m]));
  const seen = new Set<number>();
  const entries: ListEntry[] = [];
  const unresolved: ImportedRaw[] = [];
  let duplicatesSkipped = 0;
  for (const r of raw) {
    const media = r.media
      ?? (r.anilistId ? byAnilist.get(r.anilistId) : undefined)
      ?? (r.malId ? byMal.get(r.malId) : undefined);
    if (!media) { unresolved.push(r); continue; }
    if (seen.has(media.id)) { duplicatesSkipped++; continue; }
    seen.add(media.id);
    const base = entryFromAnime(media, r.status);
    entries.push({
      ...base,
      progress: media.episodes != null ? Math.min(r.progress, media.episodes) : r.progress,
      score: r.score,
      notes: r.notes,
      startedAt: r.startedAt ?? base.startedAt,
      finishedAt: r.finishedAt,
      rewatchCount: r.rewatchCount,
    });
  }
  return { entries, unresolved, duplicatesSkipped };
}
