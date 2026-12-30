import { useRef, useState } from 'react';
import { useStore } from '../stores/store';
import type { ScoreScale, TitleLanguage } from '../lib/types';
import { toCsv } from '../lib/listLogic';
import { migrate } from '../lib/storage';
import { parseMalXml, parseAniListJson, parseCsvImport, buildImportedEntries } from '../lib/phase2';
import type { ImportedRaw } from '../lib/phase2';
import { lookupMedia, AniListError } from '../lib/anilist';

const THEMES = ['tracker-dark', 'tracker-light', 'dracula', 'synthwave', 'forest', 'retro', 'cupcake'];

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export default function SettingsPage() {
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const entries = useStore((s) => s.entries);
  const importEntries = useStore((s) => s.importEntries);
  const clearData = useStore((s) => s.clearData);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [message, setMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const exportJson = () => {
    download('anime-tracker-export.json', JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), entries }, null, 2), 'application/json');
    updateSettings({ lastExportAt: new Date().toISOString() });
    setMessage('JSON backup downloaded.');
  };
  const exportCsv = () => {
    download('anime-tracker-export.csv', toCsv(entries), 'text/csv');
    updateSettings({ lastExportAt: new Date().toISOString() });
    setMessage('CSV downloaded.');
  };
  const onImport = async (file: File) => {
    setMessage(null);
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      // 1) This app's own JSON backup: entries already carry snapshots.
      if (lower.endsWith('.json')) {
        let parsed: unknown = null;
        try { parsed = JSON.parse(text); } catch { /* fall through */ }
        const own = parsed ? migrate(parsed).entries : [];
        if (own.length) {
          const total = importEntries(own, importMode);
          setMessage(`Imported ${own.length} entries from backup (${importMode}). You now have ${total} total.`);
          return;
        }
        // 2) AniList JSON export.
        const raw = parsed ? parseAniListJson(parsed) : null;
        if (raw) return await importRaw(raw, 'AniList');
        setMessage('No entries found in that JSON file. Supported: this app\'s backup, AniList JSON export.');
        return;
      }
      // 3) MyAnimeList XML export.
      if (lower.endsWith('.xml') || text.includes('<myanimelist')) {
        const raw = parseMalXml(text);
        if (!raw.length) { setMessage('No anime entries found in that XML file.'); return; }
        return await importRaw(raw, 'MyAnimeList');
      }
      // 4) CSV (this app's export format).
      const raw = parseCsvImport(text);
      if (raw.length) return await importRaw(raw, 'CSV');
      setMessage('That file could not be recognized. Supported: JSON backup, AniList JSON, MyAnimeList XML, CSV.');
    } catch (e) {
      setMessage(e instanceof AniListError ? e.message : 'Import failed. Nothing was changed.');
    } finally {
      setImporting(null);
    }
  };

  /** Resolve ids against AniList (batched, rate-limit aware), then merge/replace. */
  const importRaw = async (raw: ImportedRaw[], source: string) => {
    const anilistIds = raw.map((r) => r.anilistId).filter((n): n is number => !!n);
    const malIds = raw.filter((r) => !r.anilistId).map((r) => r.malId).filter((n): n is number => !!n);
    const resolved = [];
    const progress = (label: string) => (done: number, total: number) =>
      setImporting(`Matching ${label} titles on AniList… ${done}/${total}`);
    if (anilistIds.length) resolved.push(...await lookupMedia('anilist', anilistIds, progress(source)));
    if (malIds.length) resolved.push(...await lookupMedia('mal', malIds, progress(source)));
    const { entries: incoming, unresolved, duplicatesSkipped } = buildImportedEntries(raw, resolved);
    if (!incoming.length) {
      setMessage(`None of the ${raw.length} ${source} entries could be matched on AniList. Nothing was imported.`);
      return;
    }
    const total = importEntries(incoming, importMode);
    const parts = [
      `Imported ${incoming.length} of ${raw.length} ${source} entries (${importMode}). You now have ${total} total.`,
    ];
    if (duplicatesSkipped) parts.push(`${duplicatesSkipped} duplicate(s) in the file were skipped.`);
    if (unresolved.length) {
      const names = unresolved.slice(0, 8).map((r) => r.title).join(', ');
      parts.push(`${unresolved.length} could not be matched on AniList and were not imported: ${names}${unresolved.length > 8 ? ', …' : ''}`);
    }
    setMessage(parts.join(' '));
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="text-3xl font-bold">Settings</h1>
      {message && <div role="status" className="alert alert-info alert-soft"><span>{message}</span></div>}

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Display</h2>
        <label className="form-control">
          <span className="label-text mb-1">Score scale</span>
          <select className="select select-bordered" value={settings.scoreScale}
            onChange={(e) => updateSettings({ scoreScale: e.target.value as ScoreScale })}>
            <option value="ten">10-point</option>
            <option value="hundred">100-point</option>
            <option value="stars">5-star</option>
          </select>
          <span className="mt-1 text-xs opacity-60">Scores are stored canonically (0–100), so switching never loses precision.</span>
        </label>
        <label className="form-control">
          <span className="label-text mb-1">Title language</span>
          <select className="select select-bordered" value={settings.titleLanguage}
            onChange={(e) => updateSettings({ titleLanguage: e.target.value as TitleLanguage })}>
            <option value="english">English (fallback Romaji)</option>
            <option value="romaji">Romaji</option>
          </select>
        </label>
        <label className="form-control">
          <span className="label-text mb-1">Theme</span>
          <select className="select select-bordered" value={settings.theme}
            onChange={(e) => updateSettings({ theme: e.target.value })}>
            {THEMES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Backup &amp; export</h2>
        <p className="text-sm opacity-80">
          Your lists live only in this browser ({entries.length} entries). Export regularly —
          clearing site data or switching devices without a backup means starting over.
          {settings.lastExportAt
            ? ` Last export: ${new Date(settings.lastExportAt).toLocaleDateString()}.`
            : ' You have not exported yet.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={exportJson}>Export JSON backup</button>
          <button className="btn btn-soft" onClick={exportCsv}>Export CSV</button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="form-control">
            <span className="label-text mb-1">Import mode</span>
            <select className="select select-bordered" value={importMode} onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}>
              <option value="merge">Merge (keep existing)</option>
              <option value="replace">Replace everything</option>
            </select>
          </label>
          <button className="btn" disabled={!!importing} onClick={() => fileRef.current?.click()}>
            {importing ?? 'Import…'}
          </button>
          <input ref={fileRef} type="file" accept=".json,.xml,.csv,application/json,text/xml,text/csv" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImport(f); e.target.value = ''; }} />
        </div>
        <p className="text-xs opacity-60">
          Import accepts this app's JSON backup, an AniList JSON export, a MyAnimeList XML
          export, or this app's CSV. External titles are matched on AniList in batches;
          anything unmatched is reported, never silently dropped. AniList scores above 10
          are taken as 0–100, scores of 10 or below as 10-point.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Danger zone</h2>
        {confirmClear ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Delete all {entries.length} entries and cached data? Export first if unsure.</span>
            <button className="btn btn-error btn-sm" onClick={() => { clearData(); setConfirmClear(false); setMessage('All local data cleared.'); }}>Delete everything</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>Cancel</button>
          </div>
        ) : (
          <button className="btn btn-outline btn-error" onClick={() => setConfirmClear(true)}>Clear all local data</button>
        )}
      </section>

      <section className="space-y-1 text-sm opacity-70">
        <h2 className="text-xl font-bold text-base-content opacity-100">About</h2>
        <p>Anime data and cover art from <a className="link" href="https://anilist.co" target="_blank" rel="noreferrer">AniList</a>. Personal tracker — no account, no backend. Lists stay in this browser; AniList lookups and anonymous usage analytics leave it.</p>
      </section>
    </div>
  );
}
