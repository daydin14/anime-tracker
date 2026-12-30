import { describe, expect, it } from 'vitest';
import { formatScore, scoreOptions, snapToScale } from './scores';
import { applyPatch, dashboardStats, entryFromAnime, incrementProgress, needsBackupReminder, toCsv } from './listLogic';
import { migrate } from './storage';
import { parseMedia, parseMediaList, parseDetail, stripHtml, currentSeason, buildSearchRequest, searchCacheKey, SEARCH_CACHE_PREFIX } from './anilist';
import type { AnimeSummary } from './types';

const anime: AnimeSummary = {
  id: 1, idMal: 1, studios: ['Sunrise'], titleRomaji: 'Cowboy Bebop', titleEnglish: 'Cowboy Bebop', cover: null, banner: null,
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

describe('anilist search query builder', () => {
  it('omits unset filters and uses popularity sort with no query', () => {
    const { gql, variables } = buildSearchRequest({});
    expect(gql).toContain('query ($sort: [MediaSort])');
    expect(gql).toContain('sort: $sort');
    expect(gql).not.toContain('$search');
    expect(gql).not.toContain('$genre');
    expect(gql).not.toContain('$year');
    expect(gql).not.toContain('$format');
    expect(gql).not.toContain('format:');
    expect(variables).toEqual({ sort: ['POPULARITY_DESC'] });
    expect(variables).not.toHaveProperty('format');
    expect(Object.values(variables)).not.toContain(null);
  });
  it('includes search and SEARCH_MATCH when a query is set, without format', () => {
    const { gql, variables } = buildSearchRequest({ q: '  naruto  ' });
    expect(gql).toContain('$search: String');
    expect(gql).toContain('search: $search');
    expect(gql).not.toContain('$format');
    expect(gql).not.toContain('format: $format');
    expect(variables).toEqual({ search: 'naruto', sort: ['SEARCH_MATCH'] });
  });
  it('includes format only when set', () => {
    const empty = buildSearchRequest({ q: 'naruto', format: '' });
    expect(empty.gql).not.toContain('$format');
    expect(empty.variables).not.toHaveProperty('format');

    const tv = buildSearchRequest({ q: 'naruto', format: 'TV' });
    expect(tv.gql).toContain('$format: MediaFormat');
    expect(tv.gql).toContain('format: $format');
    expect(tv.variables.format).toBe('TV');
  });
  it('declares genre and year only when set, and never unused variables', () => {
    const { gql, variables } = buildSearchRequest({
      q: 'naruto', genre: 'Action', year: 2002, format: 'TV', sort: 'SCORE_DESC',
    });
    expect(gql).toContain('$search: String');
    expect(gql).toContain('$genre: String');
    expect(gql).toContain('$year: Int');
    expect(gql).toContain('$format: MediaFormat');
    expect(gql).toContain('$sort: [MediaSort]');
    expect(gql).toContain('genre: $genre');
    expect(gql).toContain('seasonYear: $year');
    expect(variables).toEqual({
      search: 'naruto', genre: 'Action', year: 2002, format: 'TV', sort: ['SCORE_DESC'],
    });
    for (const name of Object.keys(variables)) {
      expect(gql).toContain(`$${name}`);
    }
  });
  it('bumps the search cache key so stale empty results are ignored', () => {
    const { variables } = buildSearchRequest({ q: 'naruto' });
    const key = searchCacheKey(variables);
    expect(SEARCH_CACHE_PREFIX).toBe('search:v2:');
    expect(key.startsWith('search:v2:')).toBe(true);
    expect(key.startsWith('search:{')).toBe(false);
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

import { groupCalendar, localDateKey, deepStats, parseMalXml, parseAniListJson, parseCsvImport, buildImportedEntries, normalizeImportedScore } from './phase2';
import { parseAiringSchedules, shapeSeasonal, shiftSeason } from './anilist';
import type { AiringItem } from './anilist';

describe('airing calendar grouping (local timezone)', () => {
  const mk = (d: Date, id: number): AiringItem => ({
    scheduleId: id, episode: 1, airingAt: Math.floor(d.getTime() / 1000),
    anime: { ...anime, id },
  });
  it('buckets by local day, drops outside window, sorts within day', () => {
    const start = new Date(2026, 11, 30); // local Dec 30
    const items = [
      mk(new Date(2026, 11, 30, 23, 30), 1),
      mk(new Date(2026, 11, 30, 1, 0), 2),
      mk(new Date(2027, 0, 5, 12, 0), 3), // last day of 7
      mk(new Date(2027, 0, 6, 12, 0), 4), // outside
      mk(new Date(2026, 11, 29, 12, 0), 5), // before
    ];
    const days = groupCalendar(items, start, 7, new Date(2026, 11, 30, 10));
    expect(days).toHaveLength(7);
    expect(days[0].dateKey).toBe('2026-12-30');
    expect(days[0].isToday).toBe(true);
    expect(days[0].items.map((i) => i.scheduleId)).toEqual([2, 1]);
    expect(days[6].items.map((i) => i.scheduleId)).toEqual([3]);
    expect(days.flatMap((d) => d.items)).toHaveLength(3);
  });
  it('localDateKey uses local components', () => {
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('parses schedules, filters adult + junk', () => {
    const raw = [
      { id: 1, episode: 3, airingAt: 200, media: { id: 9, title: { romaji: 'A' } } },
      { id: 2, episode: 1, airingAt: 100, media: { id: 10, title: { romaji: 'B' }, isAdult: true } },
      { id: 3, episode: 1, airingAt: 'x', media: { id: 11 } },
      null,
    ];
    const parsed = parseAiringSchedules(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].anime.id).toBe(9);
  });
});

describe('seasonal shaping', () => {
  const mk = (id: number, pop: number, score: number, format = 'TV') =>
    ({ ...anime, id, popularity: pop, averageScore: score, format, titleRomaji: `T${id}` });
  it('dedupes, filters format, sorts', () => {
    const items = [mk(1, 10, 90), mk(2, 99, 50), mk(2, 99, 50), mk(3, 50, 70, 'MOVIE')];
    expect(shapeSeasonal(items, 'popularity').map((a) => a.id)).toEqual([2, 3, 1]);
    expect(shapeSeasonal(items, 'score').map((a) => a.id)).toEqual([1, 3, 2]);
    expect(shapeSeasonal(items, 'popularity', 'MOVIE').map((a) => a.id)).toEqual([3]);
  });
  it('shifts seasons across years', () => {
    expect(shiftSeason('WINTER', 2027, -1)).toEqual({ season: 'FALL', year: 2026 });
    expect(shiftSeason('FALL', 2026, 1)).toEqual({ season: 'WINTER', year: 2027 });
    expect(shiftSeason('SPRING', 2026, 4)).toEqual({ season: 'SPRING', year: 2027 });
  });
});

describe('deep stats', () => {
  it('histogram, format, studio, decade, genre completion', () => {
    const a = { ...entryFromAnime(anime, 'completed'), progress: 26, score: 95 };
    const b = { ...entryFromAnime({ ...anime, id: 2, format: 'MOVIE', seasonYear: 2016, studios: [], genres: ['Action', 'Drama'] }, 'watching'), score: 55 };
    const c = { ...entryFromAnime({ ...anime, id: 3, seasonYear: 2019, genres: ['Drama'] }, 'completed'), score: null };
    const d = deepStats([a, b, c]);
    expect(d.scoredCount).toBe(2);
    expect(d.scoreHistogram[9].count).toBe(1); // 91-100
    expect(d.scoreHistogram[5].count).toBe(1); // 51-60
    expect(d.formatCounts).toContainEqual({ label: 'TV', count: 2 });
    expect(d.studioCounts).toContainEqual({ label: 'Sunrise', count: 2 });
    expect(d.studioUnknown).toBe(1);
    expect(d.decadeCounts).toEqual([{ label: '1990s', count: 1 }, { label: '2010s', count: 2 }]);
    const action = d.genreCompletion.find((g) => g.genre === 'Action');
    expect(action).toEqual({ genre: 'Action', total: 2, completed: 1, rate: 50 });
  });
});

describe('import parsing', () => {
  const malXml = `<?xml version="1.0"?><myanimelist>
    <anime><series_animedb_id>1</series_animedb_id>
      <series_title><![CDATA[Cowboy Bebop]]></series_title>
      <series_episodes>26</series_episodes>
      <my_watched_episodes>26</my_watched_episodes>
      <my_score>9</my_score><my_status>Completed</my_status>
      <my_start_date>2020-01-02</my_start_date><my_finish_date>0000-00-00</my_finish_date>
      <my_comments>Great &amp; jazzy</my_comments><my_times_watched>1</my_times_watched>
    </anime>
    <anime><series_animedb_id>21</series_animedb_id>
      <series_title>One Piece</series_title>
      <my_watched_episodes>100</my_watched_episodes>
      <my_score>0</my_score><my_status>Watching</my_status>
    </anime>
    <anime><series_title>No id</series_title></anime>
  </myanimelist>`;
  it('parses MAL XML', () => {
    const raw = parseMalXml(malXml);
    expect(raw).toHaveLength(2);
    expect(raw[0]).toMatchObject({ malId: 1, title: 'Cowboy Bebop', status: 'completed', progress: 26, score: 90, notes: 'Great & jazzy', startedAt: '2020-01-02', finishedAt: null, rewatchCount: 1 });
    expect(raw[1].score).toBeNull();
  });
  it('parses AniList JSON shapes', () => {
    const entry = { mediaId: 21, status: 'CURRENT', progress: 5, score: 8.5, repeat: 0,
      media: { id: 21, idMal: 21, title: { romaji: 'ONE PIECE', english: 'One Piece' } } };
    const fromLists = parseAniListJson({ lists: [{ name: 'Watching', entries: [entry] }] });
    expect(fromLists).toHaveLength(1);
    expect(fromLists![0]).toMatchObject({ anilistId: 21, malId: 21, status: 'watching', progress: 5, score: 85 });
    const fromCollection = parseAniListJson({ data: { MediaListCollection: { lists: [{ entries: [entry] }] } } });
    expect(fromCollection).toHaveLength(1);
    expect(parseAniListJson({ nope: true })).toBeNull();
    expect(normalizeImportedScore(86)).toBe(86);
    expect(normalizeImportedScore(0)).toBeNull();
  });
  it('parses CSV export format', () => {
    const csv = 'animeId,titleRomaji,titleEnglish,status,progress,episodes,score100,rewatchCount,startedAt,finishedAt,genres,notes\n'
      + '1,Cowboy Bebop,,completed,26,26,90,1,2020-01-02,,Action; Sci-Fi,"said ""hi"""';
    const raw = parseCsvImport(csv);
    expect(raw).toHaveLength(1);
    expect(raw[0]).toMatchObject({ anilistId: 1, status: 'completed', score: 90, notes: 'said "hi"' });
  });
  it('builds entries, reports unresolved, dedupes', () => {
    const raw = parseMalXml(malXml);
    const resolved = [{ ...anime, id: 1, idMal: 1 }];
    const dup = [...raw, raw[0]];
    const result = buildImportedEntries(dup, resolved);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({ animeId: 1, status: 'completed', progress: 26, score: 90 });
    expect(result.unresolved.map((r) => r.title)).toEqual(['One Piece']);
    expect(result.duplicatesSkipped).toBe(1);
  });
});
