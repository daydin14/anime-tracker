# Dave's Anime Tracker — Product & Technical Spec (No-Backend PWA)

**Status:** Phase 1 built 2026-12-30 (v0.1.0) · **Supersedes** the earlier backend spec
(ASP.NET Core + SQLite + accounts). Direction changed 2026-12-30: no backend.

## 1. Overview

A personal anime tracker as an installable PWA: discover and search anime, organize
five status lists, track episode progress and scores, and see watching stats.
Anime metadata comes from the AniList GraphQL API, called **directly from the
browser** (no API key, CORS open). Lists live in **localStorage** — no account,
no server, $0 to run on GitHub Pages.

**Design principles**
- Your data is yours: JSON/CSV export from day one, prominent backup reminder.
- Fast list management: add and +1 progress in seconds.
- Offline-friendly: lists render from embedded metadata snapshots; cover art cached.

**Tradeoffs accepted with no backend**
- No multi-device sync, no accounts, no public profile. One browser = one list.
- Clearing site data wipes the list — mitigated by export/import + 30-day backup reminder.
- Optional sync can be added later (free-tier BaaS or Gist storage) without changing the data model.

## 2. Decisions (carried over + new)

1. **Name:** Dave's Anime Tracker
2. **Score scales:** all three — 10-point, 100-point, 5-star — toggle in Settings.
   Canonical storage 0–100 (null = unrated); switching is display-only.
3. **UI:** Tailwind v4 + DaisyUI v5, custom dark/light themes + DaisyUI themes.
4. **Manga:** later phase.
5. **Hosting:** GitHub Pages, static, PWA installable, auto-update service worker.
6. **Title language:** English default, Romaji toggle.
7. **Repo/base:** base path `/anime-tracker/` assumed — repo name not final.
   Change `BASE` in `client/vite.config.ts` (+ favicon href in `index.html`) if renamed.

## 3. Phase 1 scope (built)

- **Discover:** trending / this-season / all-time popular rows (one AniList query),
  continue-watching strip with +1.
- **Search:** debounced title search + genre/year/format/sort filters.
- **Detail:** synopsis, format/status/episodes/duration/season/studio, community score,
  next-episode airing time, genres, trailer (YouTube), characters, staff, relations.
- **Lists:** Watching / Completed / Plan to Watch / On Hold / Dropped; entry editor
  (status, score, progress +1 with auto-complete, notes, start/finish dates, rewatches);
  My Lists tabs + filter + sort (updated/title/score/progress), grouped view.
- **Dashboard:** totals, episodes/hours watched, mean score, completion rate,
  status counts, genre breakdown bars, watching-now.
- **Settings:** score scale, title language, theme, JSON export/import (merge/replace),
  CSV export, clear-all-data, AniList attribution.
- Empty states, skeletons, readable rate-limit errors, mobile dock nav.

## 4. Architecture

- React 19 + Vite + TypeScript, React Router (clean URLs + build-time
  `index.html → 404.html` copy for GitHub Pages deep links), Zustand.
- `client/` structure; workflows in `.github/workflows/` (CI + Pages deploy).
- **AniList client** (`src/lib/anilist.ts`): GraphQL POST to `https://graphql.anilist.co`,
  responses cached in localStorage with TTLs (home 30m, search 10m, detail 6h),
  debounced search — stays well under the ~30–90 req/min/IP rate limit.
  Pure parse functions, fixture-tested.
- **Storage** (`src/lib/storage.ts`): versioned localStorage repository
  (`daves-anime-tracker:data`, schema v1) with `migrate()` for older shapes;
  settings and API cache in separate keys. Entries embed a metadata snapshot
  (titles, cover, episodes, genres…) so lists work fully offline.
- **PWA:** vite-plugin-pwa, auto-update, manifest + 192/512/maskable/apple icons,
  cover-art runtime cache (CacheFirst, AniList CDN), navigate fallback.

## 5. AniList terms note

AniList's terms prohibit competing tracker services and mass collection/backup use.
This is a personal, local-only tracker: minimal caching (short TTLs, list snapshots),
no bulk scraping, attribution in footer/Settings, provider kept behind a small
client module so swapping to Jikan/Kitsu stays contained if it ever goes public.

## 6. Later phases (not built)

- Airing calendar for Watching list; seasonal chart page.
- Import: MyAnimeList XML, AniList public list by username.
- Custom lists; recommendations; manga tracking.
- Optional sync (BaaS/Gist) if multi-device becomes worth it.
