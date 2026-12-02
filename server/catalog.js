import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readCache, writeCache } from './cache.js';
import { cleanCatalogSong } from '../utils/textUtils.js';
import { calculateRankings, fetchRankings } from './rankings.js';

const key = 'catalog:all-time';
const day = 86400;
let inFlight;
let seed;

function readRows(bytes) {
  return JSON.parse(gunzipSync(bytes).toString('utf8')).map(cleanCatalogSong);
}

function bundledRows() {
  seed ??= readFile(join(process.cwd(), 'server/data/all-time.json.gz')).then(readRows);
  return seed;
}

export async function refreshCatalog() {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const raw = await fetchRankings();
    // A changed upstream table must not replace the historical catalog with a fragment.
    if (raw.length < 2000 || !raw.some(song => song.rankings['1999'] === 1)) {
      throw new Error('Incomplete historical catalog');
    }
    const songs = calculateRankings(raw).map(cleanCatalogSong);
    const updatedAt = Date.now();
    const packed = gzipSync(JSON.stringify(songs)).toString('base64');
    const saved = await writeCache(key, { updatedAt, packed }, 30 * day);
    return { songs, updatedAt, saved, source: 'wikipedia' };
  })().finally(() => { inFlight = undefined; });
  return inFlight;
}

export async function getCatalog() {
  const cached = await readCache(key);
  let snapshot;
  if (cached?.packed) {
    try {
      snapshot = { songs: readRows(Buffer.from(cached.packed, 'base64')), updatedAt: cached.updatedAt, source: 'cache' };
      if (Date.now() - snapshot.updatedAt < day * 1000) return snapshot;
    } catch {
      console.warn('Unreadable catalog cache; refreshing from Wikipedia');
    }
  }
  try {
    return await refreshCatalog();
  } catch {
    if (snapshot) return { ...snapshot, source: 'stale' };
    return { songs: await bundledRows(), source: 'bundled' };
  }
}
