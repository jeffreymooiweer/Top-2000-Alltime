import { readCache, writeCache } from './cache.js';

const week = 7 * 86400;
const inFlight = new Map();

function songKey(artist, title) {
  return 'itunes:' + JSON.stringify([artist.trim().toLowerCase(), title.trim().toLowerCase()]);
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

async function fromApple(artist, title, key) {
  const query = new URLSearchParams({ term: artist + ' ' + title, media: 'music', entity: 'song', country: 'NL', limit: '1' });
  const result = await fetch('https://itunes.apple.com/search?' + query, { signal: AbortSignal.timeout(3500) });
  if (!result.ok) throw new Error('Apple search is unavailable');
  const track = (await result.json()).results?.[0];
  const cover = appleUrl(track?.artworkUrl100, true);
  const data = { coverUrl: cover?.replace('100x100', '600x600') ?? null, previewUrl: appleUrl(track?.previewUrl, false) };
  if (!data.coverUrl && !data.previewUrl) return null;
  await writeCache(key, data, week);
  return data;
}

export async function getMetadata(artist, title) {
  const key = songKey(artist, title);
  const cached = await readCache(key);
  if (cached) return Response.json(cached);
  try {
    if (!inFlight.has(key)) {
      inFlight.set(key, fromApple(artist, title, key).finally(() => inFlight.delete(key)));
    }
    const found = await inFlight.get(key);
    return found ? Response.json(found) : new Response(null, { status: 404 });
  } catch {
    // The browser can still query Apple from the visitor's connection.
    return new Response(null, { status: 503 });
  }
}

export async function acceptMetadata(request) {
  let data;
  try { data = await request.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }
  const { artist, title, coverUrl, previewUrl } = data ?? {};
  if (![artist, title].every(value => typeof value === 'string' && value.trim() && value.length <= 300)) {
    return new Response('Invalid song', { status: 400 });
  }
  const metadata = { coverUrl: appleUrl(coverUrl, true), previewUrl: appleUrl(previewUrl, false) };
  if ((!metadata.coverUrl && !metadata.previewUrl) || (coverUrl && !metadata.coverUrl) || (previewUrl && !metadata.previewUrl)) {
    return new Response('Invalid Apple media URL', { status: 400 });
  }
  const key = songKey(artist, title);
  if (await readCache(key)) return Response.json({ success: true });
  const saved = await writeCache(key, metadata, week);
  return Response.json({ success: saved }, { status: saved ? 200 : 503 });
}
