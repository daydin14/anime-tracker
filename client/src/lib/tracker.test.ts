import { describe, expect, it } from 'vitest';
import { formatScore, scoreOptions, snapToScale } from './scores';
import { applyPatch, dashboardStats, entryFromAnime, incrementProgress, needsBackupReminder, toCsv } from './listLogic';
import { migrate } from './storage';
import { parseMedia, parseMediaList, parseDetail, stripHtml, currentSeason } from './anilist';
import type { AnimeSummary } from './types';

const anime: AnimeSummary = {
  id: 1, titleRomaji: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop', cover: null, banner: null,
  format: 'TV', status: 'FINISHED', episodes: 26, duration: 24, season: 'SPRING', seasonYear: 1998,
  genres: ['Action', 'Sci-Fi'], averageScore: 86, popularity: 500000,
};

describe('score conversion', () => {
  it('formats each scale from canonical 0-100', () => {
    expect(formatScore(86, 'hundred')).toBe('86');
    expect(formatScore(86, 'ten')).toBe('8.6');
    expect(formatScore(80, 'ten')).toBe('8');
    expect(formatScore(90, 'stars')).toBe('★★★★½');
    expect(formatScore(null, 'ten')).toBe('—');
  });
  it('options are canonical values', () => {
    expect(scoreOptions('ten').map((o) => o.value)).toContain(85);
    expect(scoreOptions('stars').map((o) => o.value)).toEqual([10,20,30,40,50,60,70,80,90,100]);
    expect(scoreOptions('hundred')).toHaveLength(101);
  });
  it('snaps to scale steps', () => {
    expect(snapToScale(86, 'ten')).toBe(85);
    expect(snapToScale(86, 'stars')).toBe(90);
    expect(snapToScale(86, 'hundred')).toBe(86);
  });
});

describe('list logic', () => {
  it('auto-completes at episode count', () => {
    const e = { ...entryFromAnime(anime, 'watching'), progress: 25 };
    const next = incrementProgress(e);
    expect(next.progress).toBe(26);
    expect(next.status).toBe('completed');
    expect(next.finishedAt).toBeTruthy();
  });
  it('clamps progress and completing fills progress', () => {
    const e = entryFromAnime(anime, 'watching');
    expect(applyPatch(e, { progress: 999 }).progress).toBe(26);
    expect(applyPatch(e, { status: 'completed' }).progress).toBe(26);
  });
  it('dashboard stats aggregate', () => {
    const a = { ...entryFromAnime(anime, 'completed'), progress: 26, score: 90, rewatchCount: 1 };
    const b = { ...entryFromAnime({ ...anime, id: 2, genres: ['Action'] }, 'dropped'), progress: 3, score: 50 };
    const s = dashboardStats([a, b]);
    expect(s.total).toBe(2);
    expect(s.meanScore).toBe(70);
    expect(s.episodesWatched).toBe(26 + 26 + 3);
    expect(s.completionRate).toBe(50);
    expect(s.genreCounts[0]).toEqual({ genre: 'Action', count: 2 });
  });
  it('backup reminder logic', () => {
    const e = [entryFromAnime(anime)];
    expect(needsBackupReminder([], null)).toBe(false);
    expect(needsBackupReminder(e, null)).toBe(true);
    expect(needsBackupReminder(e, new Date().toISOString())).toBe(false);
    expect(needsBackupReminder(e, '2020-01-01T00:00:00Z')).toBe(true);
  });
  it('csv escapes quotes', () => {
    const e = { ...entryFromAnime(anime), notes: 'said "hi", twice' };
    expect(toCsv([e])).toContain('"said ""hi"", twice"');
  });
});

describe('storage migration', () => {
  it('migrates v0 bare array and filters junk', () => {
    const e = entryFromAnime(anime);
    expect(migrate([e, { nope: 1 }, null]).entries).toHaveLength(1);
    expect(migrate({ entries: [e] }).version).toBe(1);
    expect(migrate(null).entries).toEqual([]);
    expect(migrate('garbage').entries).toEqual([]);
  });
});

describe('anilist parsing (fixtures)', () => {
  const raw = {
    id: 21, title: { romaji: 'ONE PIECE', english: 'One Piece' },
    coverImage: { large: 'l.jpg', extraLarge: 'xl.jpg' }, bannerImage: 'b.jpg',
    format: 'TV', status: 'RELEASING', episodes: null, duration: 24,
    season: 'FALL', seasonYear: 1999, genres: ['Action', null], averageScore: 87, popularity: 600000,
  };
  it('parses media summary', () => {
    const m = parseMedia(raw);
    expect(m.cover).toBe('xl.jpg');
    expect(m.genres).toEqual(['Action']);
    expect(m.episodes).toBeNull();
  });
  it('parses lists defensively', () => {
    expect(parseMediaList([raw, null, { title: {} }])).toHaveLength(1);
    expect(parseMediaList('nope')).toEqual([]);
  });
  it('parses detail with relations filtered to anime', () => {
    const d = parseDetail({
      ...raw,
      description: 'Pirates &amp; treasure.<br>Second line.',
      trailer: { id: 'abc', site: 'youtube' },
      studios: { nodes: [{ name: 'Toei Animation' }] },
      nextAiringEpisode: { episode: 1100, airingAt: 1700000000 },
      characters: { edges: [{ role: 'MAIN', node: { name: { full: 'Monkey D. Luffy' }, image: { medium: 'l.png' } } }] },
      staff: { edges: [{ role: 'Original Creator', node: { name: { full: 'Eiichiro Oda' } } }] },
      relations: { edges: [
        { relationType: 'SEQUEL', node: { ...raw, id: 22, type: 'ANIME' } },
        { relationType: 'ADAPTATION', node: { ...raw, id: 23, type: 'MANGA' } },
      ] },
      startDate: { year: 1999, month: 10, day: 20 }, endDate: { year: null },
    });
    expect(d.description).toContain('Pirates & treasure.');
    expect(d.studios).toEqual(['Toei Animation']);
    expect(d.characters[0].name).toBe('Monkey D. Luffy');
    expect(d.relations).toHaveLength(1);
    expect(d.nextAiring?.episode).toBe(1100);
    expect(d.startDate).toBe('1999-10-20');
    expect(d.endDate).toBeNull();
  });
  it('stripHtml and season', () => {
    expect(stripHtml('<i>Hi</i><br>there')).toBe('Hi\nthere');
    expect(currentSeason(new Date('2026-12-30'))).toEqual({ season: 'WINTER', year: 2027 });
    expect(currentSeason(new Date('2026-07-01'))).toEqual({ season: 'SUMMER', year: 2026 });
  });
});
