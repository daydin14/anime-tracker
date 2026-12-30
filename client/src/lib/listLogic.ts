import type { AnimeSummary, ListEntry, ListStatus } from './types';

export function entryFromAnime(a: AnimeSummary, status: ListStatus = 'plan'): ListEntry {
  const now = new Date().toISOString();
  return {
    animeId: a.id,
    idMal: a.idMal ?? null,
    studios: a.studios ?? [],
    titleRomaji: a.titleRomaji,
    titleEnglish: a.titleEnglish,
    cover: a.cover,
    format: a.format,
    episodes: a.episodes,
    duration: a.duration,
    genres: a.genres,
    averageScore: a.averageScore,
    seasonYear: a.seasonYear,
    status,
    progress: 0,
    score: null,
    notes: '',
    startedAt: status === 'watching' ? now.slice(0, 10) : null,
    finishedAt: null,
    rewatchCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** Apply a patch with invariants: progress clamped, auto-complete at episode count. */
export function applyPatch(entry: ListEntry, patch: Partial<ListEntry>): ListEntry {
  const next: ListEntry = { ...entry, ...patch, updatedAt: new Date().toISOString() };
  if (next.progress < 0) next.progress = 0;
  if (next.episodes != null && next.progress > next.episodes) next.progress = next.episodes;
  if (next.episodes != null && next.episodes > 0 && next.progress >= next.episodes && next.status === 'watching') {
    next.status = 'completed';
    if (!next.finishedAt) next.finishedAt = new Date().toISOString().slice(0, 10);
  }
  if (next.status === 'completed' && next.episodes != null && patch.status === 'completed') {
    next.progress = next.episodes;
    if (!next.finishedAt) next.finishedAt = new Date().toISOString().slice(0, 10);
  }
  if (next.status === 'watching' && !next.startedAt) {
    next.startedAt = new Date().toISOString().slice(0, 10);
  }
  return next;
}

export function incrementProgress(entry: ListEntry): ListEntry {
  return applyPatch(entry, { progress: entry.progress + 1, status: entry.status === 'plan' ? 'watching' : entry.status });
}

export interface DashboardStats {
  total: number;
  byStatus: Record<ListStatus, number>;
  meanScore: number | null;
  episodesWatched: number;
  hoursWatched: number;
  genreCounts: { genre: string; count: number }[];
  completionRate: number | null;
}

export function dashboardStats(entries: ListEntry[]): DashboardStats {
  const byStatus: Record<ListStatus, number> = { watching: 0, completed: 0, plan: 0, onhold: 0, dropped: 0 };
  let scoreSum = 0, scored = 0, episodes = 0, minutes = 0;
  const genres = new Map<string, number>();
  for (const e of entries) {
    byStatus[e.status]++;
    if (e.score != null) { scoreSum += e.score; scored++; }
    episodes += e.progress + e.rewatchCount * (e.episodes ?? 0);
    minutes += (e.progress + e.rewatchCount * (e.episodes ?? 0)) * (e.duration ?? 24);
    for (const g of e.genres) genres.set(g, (genres.get(g) ?? 0) + 1);
  }
  const finished = byStatus.completed + byStatus.dropped;
  return {
    total: entries.length,
    byStatus,
    meanScore: scored ? Math.round((scoreSum / scored) * 10) / 10 : null,
    episodesWatched: episodes,
    hoursWatched: Math.round((minutes / 60) * 10) / 10,
    genreCounts: [...genres.entries()].map(([genre, count]) => ({ genre, count })).sort((a, b) => b.count - a.count),
    completionRate: finished ? Math.round((byStatus.completed / finished) * 100) : null,
  };
}

export function needsBackupReminder(entries: ListEntry[], lastExportAt: string | null, now = Date.now()): boolean {
  if (entries.length === 0) return false;
  if (!lastExportAt) return true;
  return now - new Date(lastExportAt).getTime() > 30 * 24 * 60 * 60 * 1000;
}

export function toCsv(entries: ListEntry[]): string {
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const head = ['animeId','titleRomaji','titleEnglish','status','progress','episodes','score100','rewatchCount','startedAt','finishedAt','genres','notes'];
  const rows = entries.map((e) => [e.animeId,e.titleRomaji,e.titleEnglish,e.status,e.progress,e.episodes,e.score,e.rewatchCount,e.startedAt,e.finishedAt,e.genres.join('; '),e.notes].map(esc).join(','));
  return [head.join(','), ...rows].join('\n');
}
