import { create } from 'zustand';
import type { AnimeSummary, ListEntry, ListStatus, Settings } from '../lib/types';
import { loadEntries, saveEntries, loadSettings, saveSettings, clearAllData } from '../lib/storage';
import { entryFromAnime, applyPatch, incrementProgress } from '../lib/listLogic';

interface State {
  entries: ListEntry[];
  settings: Settings;
  addToList: (a: AnimeSummary, status?: ListStatus) => void;
  updateEntry: (animeId: number, patch: Partial<ListEntry>) => void;
  increment: (animeId: number) => void;
  removeEntry: (animeId: number) => void;
  importEntries: (entries: ListEntry[], mode: 'merge' | 'replace') => number;
  updateSettings: (patch: Partial<Settings>) => void;
  clearData: () => void;
}

export const useStore = create<State>((set, get) => ({
  entries: loadEntries(),
  settings: loadSettings(),
  addToList: (a, status = 'plan') => {
    if (get().entries.some((e) => e.animeId === a.id)) return;
    const entries = [entryFromAnime(a, status), ...get().entries];
    saveEntries(entries); set({ entries });
  },
  updateEntry: (animeId, patch) => {
    const entries = get().entries.map((e) => (e.animeId === animeId ? applyPatch(e, patch) : e));
    saveEntries(entries); set({ entries });
  },
  increment: (animeId) => {
    const entries = get().entries.map((e) => (e.animeId === animeId ? incrementProgress(e) : e));
    saveEntries(entries); set({ entries });
  },
  removeEntry: (animeId) => {
    const entries = get().entries.filter((e) => e.animeId !== animeId);
    saveEntries(entries); set({ entries });
  },
  importEntries: (incoming, mode) => {
    let entries: ListEntry[];
    if (mode === 'replace') {
      entries = incoming;
    } else {
      const byId = new Map(get().entries.map((e) => [e.animeId, e]));
      for (const e of incoming) if (!byId.has(e.animeId)) byId.set(e.animeId, e);
      entries = [...byId.values()];
    }
    saveEntries(entries); set({ entries });
    return entries.length;
  },
  updateSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    saveSettings(settings);
    document.documentElement.setAttribute('data-theme', settings.theme);
    set({ settings });
  },
  clearData: () => { clearAllData(); set({ entries: [] }); },
}));

export function useEntry(animeId: number): ListEntry | undefined {
  return useStore((s) => s.entries.find((e) => e.animeId === animeId));
}
