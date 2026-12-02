import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { songKey } from '../utils/itunesMatch.js';
import { readCache, writeCache } from './cache.js';

const changesKey = 'catalog:media-changes:v1';
const pageSize = 100;
let bundled;

export function bundledMedia() {
  bundled ??= readFile(join(process.cwd(), 'server/data/itunes.json.gz')).then(bytes => {
    const { tracks, unavailable = [] } = JSON.parse(gunzipSync(bytes));
    const entries = Object.entries(tracks), pages = new Map(), pageFor = new Map();
    for (let i = 0; i < entries.length; i += pageSize) {
      const group = entries.slice(i, i + pageSize);
      const body = JSON.stringify(Object.fromEntries(group.map(([key, row]) => [key, [row[1], row[2]]])));
      const hash = createHash('sha256').update(body).digest('hex').slice(0, 20);
      pages.set(hash, body);
      for (const [key] of group) pageFor.set(key, hash);
    }
    return { tracks, pages, pageFor, unavailable: new Set(unavailable) };
  }).catch(error => { bundled = undefined; throw error; });
  return bundled;
}

export async function mediaChanges() {
  const packed = await readCache(changesKey);
  if (packed) {
    try { return JSON.parse(gunzipSync(Buffer.from(packed, 'base64'))); }
    catch { /* The release snapshot is always available. */ }
  }
  return { entries: {}, cursor: 0 };
}

export async function saveMediaChanges(changes) {
  const packed = gzipSync(JSON.stringify(changes)).toString('base64');
  return writeCache(changesKey, packed, 30 * 86400);
}

export async function cachedMedia() {
  const [base, changes] = await Promise.all([bundledMedia(), mediaChanges()]);
  return { base, changes };
}

export function cachedRow(index, key) {
  const baked = index.base.tracks[key], updated = index.changes.entries[key];
  return updated && (!baked || (updated[4] ?? updated[3]) >= baked[3]) ? updated : baked;
}

export async function catalogWithMedia(songs) {
  const index = await cachedMedia();
  return songs.map(song => {
    const key = songKey(song.artist, song.title);
    const row = cachedRow(index, key), baked = index.base.tracks[key];
    const coverUrl = row?.[1] ?? null, previewUrl = row?.[2] ?? null;
    // The opening screen and confirmed absences never need a separate request.
    if (song.allTimeRank <= 20 || (!coverUrl && !previewUrl)) return { ...song, coverUrl, previewUrl };
    const unchanged = baked && baked[1] === coverUrl && baked[2] === previewUrl;
    return { ...song, mediaPage: unchanged ? index.base.pageFor.get(key) : 'updates' };
  });
}

export async function publicMedia(changesOnly) {
  const index = await cachedMedia();
  const keys = changesOnly ? Object.keys(index.changes.entries) : new Set([...Object.keys(index.base.tracks), ...Object.keys(index.changes.entries)]);
  return Object.fromEntries(Array.from(keys, key => {
    const row = cachedRow(index, key);
    return [key, [row[1], row[2]]];
  }));
}
