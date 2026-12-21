import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readCache, writeCache } from './cache.js';
import { cleanCatalogSong } from '../utils/textUtils.js';
import { fetchRankings, rankValidatedCatalog } from './rankings.js';
import release from './data/release.json' with { type: 'json' };

const key = 'catalog:validated:v2';
const day = 86400;
let inFlight;
let seed;

function readRows(bytes) {
  return JSON.parse(gunzipSync(bytes).toString('utf8')).map(cleanCatalogSong);
}

export function bundledRows() {
  seed ??= readFile(join(process.cwd(), 'server/data/all-time.json.gz')).then(readRows);
  return seed;
}

export async function refreshCatalog() {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const [{ songs: raw, revision }, previous] = await Promise.all([fetchRankings(), getCatalog()]);
    try {
      if (revision < previous.revision) throw new Error('Older Wikipedia revision');
      const result = rankValidatedCatalog(raw, { firstYear: release.first, minimumLatest: previous.validation.latest });
      const songs = result.songs.map(cleanCatalogSong);
      const updatedAt = Date.now();
      const packed = gzipSync(JSON.stringify(songs)).toString('base64');
      const { validation } = result;
      const saved = await writeCache(key, { updatedAt, packed, revision, validation }, 30 * day);
      if (!saved) throw new Error('Catalog write failed');
      return { songs, updatedAt, revision, validation, saved, changed: revision !== previous.revision, source: 'wikipedia' };
    } catch (error) {
      error.revision = revision;
      throw error;
    }
  })().finally(() => { inFlight = undefined; });
  return inFlight;
}

export async function getCatalog() {
  const cached = await readCache(key);
  let snapshot;
  if (cached?.packed && cached.revision >= release.revision && cached.validation?.latest >= release.latest) {
    try {
      snapshot = { songs: readRows(Buffer.from(cached.packed, 'base64')), updatedAt: cached.updatedAt, revision: cached.revision, validation: cached.validation, source: 'cache' };
      if (Date.now() - snapshot.updatedAt < day * 1000) return snapshot;
    } catch {
      console.warn('Unreadable catalog cache; using the release snapshot');
    }
  }
  if (snapshot) return { ...snapshot, source: 'stale' };
  const { revision, ...validation } = release;
  return { songs: await bundledRows(), revision, validation, source: 'bundled' };
}
