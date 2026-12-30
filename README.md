# Dave's Anime Tracker

Track anime lists, episode progress, and scores — no account, no backend.
Your lists live in your browser; anime data comes from
[AniList](https://anilist.co).

**Live:** _link placeholder — add the GitHub Pages URL once the repo is created_

## Features

- Discover trending, this-season, and all-time popular anime
- Search with genre / year / format / sort filters
- Detail pages: synopsis, trailer, characters, staff, relations, next-episode time
- Five lists (Watching, Completed, Plan to Watch, On Hold, Dropped) with
  progress +1, auto-complete, notes, dates, and rewatch counts
- Three score scales — 10-point, 100-point, 5-star — switch anytime
- Dashboard stats: episodes/hours watched, mean score, genre breakdown
- English or Romaji titles, multiple themes
- Installable PWA, works offline for your lists
- JSON backup export/import and CSV export — your data is yours

## Tech

React + Vite + TypeScript, Tailwind CSS + DaisyUI, React Router, Zustand,
vite-plugin-pwa. AniList GraphQL called directly from the browser with
localStorage response caching. Lists persist in a versioned localStorage
repository. Hosted as a static site (GitHub Pages), $0 to run.

## Run locally

```bash
cd client
npm install
npm run dev
```

```bash
npm run typecheck
npm test
npm run build
```

## Data & privacy

No account and no server: lists, scores, and notes are stored only in your
browser's localStorage. Export a JSON backup from Settings regularly —
clearing site data removes your list. Anime metadata and cover art are
provided by AniList.
