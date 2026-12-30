export type ListStatus = 'watching' | 'completed' | 'plan' | 'onhold' | 'dropped';
export const STATUSES: { id: ListStatus; label: string }[] = [
  { id: 'watching', label: 'Watching' },
  { id: 'completed', label: 'Completed' },
  { id: 'plan', label: 'Plan to Watch' },
  { id: 'onhold', label: 'On Hold' },
  { id: 'dropped', label: 'Dropped' },
];
export type ScoreScale = 'ten' | 'hundred' | 'stars';
export type TitleLanguage = 'english' | 'romaji';

export interface AnimeSummary {
  id: number;
  idMal: number | null;
  studios: string[];
  titleRomaji: string;
  titleEnglish: string | null;
  cover: string | null;
  banner: string | null;
  format: string | null;
  status: string | null;
  episodes: number | null;
  duration: number | null;
  season: string | null;
  seasonYear: number | null;
  genres: string[];
  averageScore: number | null;
  popularity: number | null;
}

export interface AnimeDetail extends AnimeSummary {
  description: string | null;
  trailerId: string | null;
  trailerSite: string | null;
  characters: { name: string; image: string | null; role: string | null }[];
  staff: { name: string; role: string | null }[];
  relations: (AnimeSummary & { relationType: string })[];
  nextAiring: { episode: number; airingAt: number } | null;
  startDate: string | null;
  endDate: string | null;
}

/** A list entry embeds a metadata snapshot so lists render fully offline. */
export interface ListEntry {
  animeId: number;
  idMal: number | null;
  studios: string[];
  titleRomaji: string;
  titleEnglish: string | null;
  cover: string | null;
  format: string | null;
  episodes: number | null;
  duration: number | null;
  genres: string[];
  averageScore: number | null;
  seasonYear: number | null;
  status: ListStatus;
  progress: number;
  /** Canonical 0-100, null = unrated. Display converts per chosen scale. */
  score: number | null;
  notes: string;
  startedAt: string | null;
  finishedAt: string | null;
  rewatchCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  scoreScale: ScoreScale;
  titleLanguage: TitleLanguage;
  theme: string;
  lastExportAt: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  scoreScale: 'ten',
  titleLanguage: 'english',
  theme: 'tracker-dark',
  lastExportAt: null,
};

export function displayTitle(
  a: { titleRomaji: string; titleEnglish: string | null },
  lang: TitleLanguage,
): string {
  return lang === 'english' ? a.titleEnglish ?? a.titleRomaji : a.titleRomaji;
}
