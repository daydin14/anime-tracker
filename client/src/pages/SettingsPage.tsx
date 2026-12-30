import { useRef, useState } from 'react';
import { useStore } from '../stores/store';
import type { ScoreScale, TitleLanguage } from '../lib/types';
import { toCsv } from '../lib/listLogic';
import { migrate } from '../lib/storage';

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
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const { entries: incoming } = migrate(parsed);
      if (!incoming.length) { setMessage('No entries found in that file.'); return; }
      const total = importEntries(incoming, importMode);
      setMessage(`Imported ${incoming.length} entries (${importMode}). You now have ${total} total.`);
    } catch {
      setMessage('That file could not be read as an export.');
    }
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
          <button className="btn" onClick={() => fileRef.current?.click()}>Import JSON…</button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImport(f); e.target.value = ''; }} />
        </div>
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
        <p>Anime data and cover art from <a className="link" href="https://anilist.co" target="_blank" rel="noreferrer">AniList</a>. Personal tracker — no account, no backend, nothing leaves your browser except AniList lookups.</p>
      </section>
    </div>
  );
}
