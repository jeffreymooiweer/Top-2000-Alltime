import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readCache, writeCache } from './cache.js';
import { searchTerm, selectTrack, songKey } from '../utils/itunesMatch.js';

const day = 86400;
const inFlight = new Map();
let seed;
let backoffUntil = 0;

function bundledCache() {
  seed ??= readFile(join(process.cwd(), 'server/data/itunes.json.gz'))
    .then(bytes => JSON.parse(gunzipSync(bytes).toString('utf8')))
    .catch(() => ({ tracks: {} }));
  return seed;
}

function appleUrl(value, artwork) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const allowed = url.hostname.endsWith('.mzstatic.com') ||
      (!artwork && (url.hostname.endsWith('.itunes.apple.com') || url.hostname.endsWith('.music.apple.com')));
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && allowed ? url.href : null;
  } catch {
    return null;
  }
}

export function mediaLinks(track) {
  const cover = appleUrl(track?.artworkUrl100, true);
  const previewUrl = appleUrl(track?.previewUrl, false);
  return cover || previewUrl ? { coverUrl: cover?.replace(/\/100x100(?=[a-z.])/i, '/600x600') ?? null, previewUrl } : null;
}

async function fromApple(artist, title, trackId) {
  const query = trackId
    ? 'lookup?' + new URLSearchParams({ id: String(trackId), country: 'NL' })
    : 'search?' + new URLSearchParams({ term: searchTerm(artist, title), media: 'music', entity: 'song', country: 'NL', limit: '25' });
  const result = await fetch('https://itunes.apple.com/' + query, { signal: AbortSignal.timeout(8000) });
  if (result.status === 429 || result.status === 403) {
    const retry = Number(result.headers.get('Retry-After'));
    backoffUntil = Date.now() + Math.max(60, Number.isFinite(retry) ? retry : 0) * 1000;
  }
  if (!result.ok) throw new Error('Apple search is unavailable');
  const data = await result.json();
  if (!Array.isArray(data.results)) throw new Error('Incomplete Apple response');
  return mediaLinks(selectTrack(artist, title, data.results));
}

async function resolveMetadata(artist, title, identity) {
  const bundle = await bundledCache();
  const entry = bundle.tracks[identity];
  const baseline = entry && { coverUrl: entry[1], previewUrl: entry[2] };
  if (baseline && Math.floor(Date.now() / (day * 1000)) - entry[3] < 30) return { value: baseline };

  const key = 'itunes:v2:' + identity;
  const cached = await readCache(key);
  if (cached) return { value: cached.missing ? null : cached };

  try {
    if (Date.now() < backoffUntil) throw new Error('Apple rate limit');
    let value = entry ? await fromApple(artist, title, entry[0]) : null;
    if (!value) value = await fromApple(artist, title);
    await writeCache(key, value || { missing: true }, value ? 7 * day : 3600);
    return { value };
  } catch {
    if (baseline) return { value: baseline };
    return { retry: Math.max(15, Math.ceil((backoffUntil - Date.now()) / 1000)) };
  }
}

export async function getMetadata(artist, title) {
  const key = songKey(artist, title);
  if (!inFlight.has(key)) {
    inFlight.set(key, resolveMetadata(artist, title, key).finally(() => inFlight.delete(key)));
  }
  const { value, retry } = await inFlight.get(key);
  if (retry) return new Response(null, { status: 503, headers: { 'Retry-After': String(retry) } });
  return value ? Response.json(value) : new Response(null, { status: 404 });
}

export async function acceptMetadata(request) {
  let data;
  try { data = await request.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }
  const { artist, title, coverUrl, previewUrl } = data ?? {};
  if (![artist, title].every(value => typeof value === 'string' && value.trim() && value.length <= 300)) {
    return new Response('Invalid song', { status: 400 });
  }
  if ((!coverUrl && !previewUrl) || (coverUrl && !appleUrl(coverUrl, true)) || (previewUrl && !appleUrl(previewUrl, false))) {
    return new Response('Invalid Apple media URL', { status: 400 });
  }
  // Older clients POST their best guess. Only Apple-confirmed recordings enter the shared cache.
  const verified = await getMetadata(artist, title);
  return Response.json({ success: verified.ok }, { status: verified.status, headers: verified.headers.has('Retry-After') ? { 'Retry-After': verified.headers.get('Retry-After') } : {} });
}
