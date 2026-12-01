import { API_BASE } from './api';

interface Metadata {
  coverUrl: string | null;
  previewUrl: string | null;
}

type Entry = { value: Metadata; expires: number };
const storedKey = 'top2000_itunes_v1';
const empty: Metadata = { coverUrl: null, previewUrl: null };
const week = 7 * 86400000;
const misses = 3600000;
const pending = new Map<string, Promise<Metadata>>();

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

function searchApple(term: string): Promise<{ results: { artworkUrl100?: string; previewUrl?: string }[] }> {
  return new Promise((resolve, reject) => {
    const name = 'top2000Apple' + Math.random().toString(36).slice(2);
    const script = document.createElement('script');
    const callbacks = window as unknown as Record<string, (data: Parameters<typeof resolve>[0]) => void>;
    const cleanup = () => { delete callbacks[name]; script.remove(); clearTimeout(timer); };
    const fail = () => { cleanup(); reject(new Error('Apple search unavailable')); };
    const timer = setTimeout(fail, 5000);
    callbacks[name] = result => { cleanup(); resolve(result); };
    script.onerror = fail;
    const params = new URLSearchParams({ term, media: 'music', entity: 'song', limit: '1', country: 'NL', callback: name });
    script.src = 'https://itunes.apple.com/search?' + params;
    document.body.appendChild(script);
  });
}

async function load(artist: string, title: string, key: string): Promise<Metadata> {
  try {
    const response = await fetch(API_BASE + '/itunes?' + new URLSearchParams({ artist, title }));
    if (response.ok) {
      const value: Metadata = await response.json();
      remember(key, value, week);
      return value;
    }
  } catch { /* Apple is also reachable directly from the browser. */ }

  const clean = (text: string) => text.toLowerCase().replace(/[^\w\s]/g, '').trim();
  const terms = new Set([artist + ' ' + title, clean(artist) + ' ' + clean(title), title + ' ' + artist, title]);
  let complete = true;
  for (const term of terms) {
    try {
      const track = (await searchApple(term)).results[0];
      if (!track?.artworkUrl100 && !track?.previewUrl) continue;
      const value = { coverUrl: track.artworkUrl100?.replace('100x100', '600x600') ?? null, previewUrl: track.previewUrl ?? null };
      remember(key, value, week);
      void fetch(API_BASE + '/itunes', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artist, title, ...value }),
      }).catch(() => undefined);
      return value;
    } catch { complete = false; }
  }
  remember(key, empty, complete ? misses : 60000);
  return empty;
}

export function fetchSongMetadata(artist: string, title: string): Promise<Metadata> {
  const key = JSON.stringify([artist.trim().toLowerCase(), title.trim().toLowerCase()]);
  const known = cache.get(key);
  if (known && known.expires > Date.now()) return Promise.resolve(known.value);
  const existing = pending.get(key);
  if (existing) return existing;
  const job = load(artist, title, key).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}
