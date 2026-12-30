import type { ListEntry, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';

export const SCHEMA_VERSION = 1;
const DATA_KEY = 'daves-anime-tracker:data';
const SETTINGS_KEY = 'daves-anime-tracker:settings';
const CACHE_PREFIX = 'daves-anime-tracker:cache:';

export interface StoredData {
  version: number;
  entries: ListEntry[];
}

/**
 * Migrate any older/foreign shape to the current schema.
 * v0 (pre-release shape): a bare array of entries, or { entries } without version.
 */
export function migrate(raw: unknown): StoredData {
  if (Array.isArray(raw)) return { version: SCHEMA_VERSION, entries: raw.filter(isEntry).map(normalizeEntry) };
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const entries = Array.isArray(obj.entries) ? obj.entries.filter(isEntry).map(normalizeEntry) : [];
    // Future migrations slot in here by obj.version.
    return { version: SCHEMA_VERSION, entries };
  }
  return { version: SCHEMA_VERSION, entries: [] };
}

/** Fill fields added after schema v1 (studios/idMal) on older stored entries. */
function normalizeEntry(e: ListEntry): ListEntry {
  return { ...e, studios: Array.isArray(e.studios) ? e.studios : [], idMal: e.idMal ?? null, genres: e.genres ?? [] };
}

function isEntry(v: unknown): v is ListEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Record<string, unknown>;
  return typeof e.animeId === 'number' && typeof e.titleRomaji === 'string' && typeof e.status === 'string';
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadEntries(): ListEntry[] {
  return migrate(read(DATA_KEY)).entries;
}

export function saveEntries(entries: ListEntry[]): void {
  const data: StoredData = { version: SCHEMA_VERSION, entries };
  try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); } catch { /* quota: lists are small; ignore */ }
}

export function loadSettings(): Settings {
  const raw = read(SETTINGS_KEY) as Partial<Settings> | null;
  return { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

/** TTL cache for AniList responses, keyed by query+variables hash string. */
export function cacheGet<T>(key: string): T | null {
  const raw = read(CACHE_PREFIX + key) as { at: number; ttl: number; value: T } | null;
  if (!raw || Date.now() - raw.at > raw.ttl) return null;
  return raw.value;
}

export function cacheSet(key: string, value: unknown, ttlMs: number): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), ttl: ttlMs, value }));
  } catch {
    // Quota: drop all API cache and retry once.
    clearApiCache();
    try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), ttl: ttlMs, value })); } catch { /* give up */ }
  }
}

export function clearApiCache(): void {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(CACHE_PREFIX)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
}

export function clearAllData(): void {
  localStorage.removeItem(DATA_KEY);
  clearApiCache();
}
