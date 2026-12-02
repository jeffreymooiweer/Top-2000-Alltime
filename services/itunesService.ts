import { API_BASE } from './api';
import { songKey } from '../utils/itunesMatch.js';

export interface Metadata {
  coverUrl: string | null;
  previewUrl: string | null;
  retryAfter?: number;
}

type Entry = { value: Metadata; expires: number };
const storedKey = 'top2000_itunes_v2';
const empty = { coverUrl: null, previewUrl: null };
const pending = new Map<string, Promise<Metadata>>();
const waiting: (() => void)[] = [];
let active = 0;

function restore(): Map<string, Entry> {
  try {
    const rows: [string, Entry][] = JSON.parse(localStorage.getItem(storedKey) || '[]');
    return new Map(rows.filter(([, entry]) => entry?.value && entry.expires > Date.now()));
  } catch { return new Map(); }
}

const cache = restore();

function remember(key: string, value: Metadata, ttl: number) {
  cache.delete(key);
  cache.set(key, { value, expires: Date.now() + ttl });
  while (cache.size > 200) cache.delete(cache.keys().next().value!);
  try { localStorage.setItem(storedKey, JSON.stringify([...cache])); } catch { /* Browser storage is optional. */ }
}

async function load(artist: string, title: string, key: string): Promise<Metadata> {
  if (active >= 3) await new Promise<void>(resolve => waiting.push(resolve));
  else active++;
  try {
    const query = new URLSearchParams({ artist, title, v: '2' });
    const response = await fetch(API_BASE + '/itunes?' + query, { signal: AbortSignal.timeout(20000) });
    if (response.status === 404) {
      remember(key, empty, 3600000);
      return empty;
    }
    if (response.ok) {
      const value: Metadata = await response.json();
      if (value.coverUrl || value.previewUrl) {
        remember(key, value, 7 * 86400000);
        return value;
      }
    }
    const seconds = Number(response.headers.get('Retry-After'));
    return { ...empty, retryAfter: Math.max(15, Number.isFinite(seconds) ? seconds : 0) * 1000 };
  } catch {
    return { ...empty, retryAfter: 15000 };
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

export function fetchSongMetadata(artist: string, title: string): Promise<Metadata> {
  const key = songKey(artist, title);
  const known = cache.get(key);
  if (known && known.expires > Date.now()) return Promise.resolve(known.value);
  const existing = pending.get(key);
  if (existing) return existing;
  const job = load(artist, title, key).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}
