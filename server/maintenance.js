import { invalidateByTag } from '@vercel/functions';
import { readCache, writeCache } from './cache.js';
import { getCatalog, refreshCatalog } from './catalog.js';
import { cachedMedia, mediaCoverage } from './media-index.js';
import { refreshMedia } from './refresh-media.js';

const historyKey = 'maintenance:updates:v1';
const historyTtl = 30 * 86400;
let pending;

export async function catalogStatus(includeMissing = false) {
  const [snapshot, index, history] = await Promise.all([getCatalog(), cachedMedia(), readCache(historyKey)]);
  return {
    revision: snapshot.revision,
    source: snapshot.source,
    updatedAt: snapshot.updatedAt ? new Date(snapshot.updatedAt).toISOString() : null,
    validation: snapshot.validation,
    media: mediaCoverage(snapshot.songs, index, snapshot.validation.latest, includeMissing),
    lastAutomaticSuccess: history?.lastAutomaticSuccess ?? null,
    lastSuccess: history?.lastSuccess ?? null,
    attempts: history?.attempts ?? [],
  };
}

function failureCode(error) {
  if (error.validation) return 'invalid_positions';
  if (error.name === 'TimeoutError') return 'source_timeout';
  if (error.message === 'Catalog write failed') return 'catalog_write_failed';
  if (error.message === 'Older Wikipedia revision') return 'older_revision';
  if (error.message === 'Missing historical editions') return 'missing_editions';
  if (error.message === 'Duplicate or missing recording ID') return 'invalid_recordings';
  if (/^Wikipedia HTTP \d{3}$/.test(error.message)) return 'wikipedia_http_' + error.message.slice(-3);
  return 'source_or_parser_error';
}

export function appendAttempt(history, entry) {
  return {
    lastSuccess: entry.catalogSaved ? entry : history?.lastSuccess ?? null,
    lastAutomaticSuccess: entry.catalogSaved && entry.trigger === 'cron' ? entry : history?.lastAutomaticSuccess ?? null,
    attempts: [entry, ...(history?.attempts ?? [])].slice(0, 35),
  };
}

async function maintain(trigger, updateMedia) {
  const start = Date.now();
  const entry = { startedAt: new Date(start).toISOString(), trigger, catalogSaved: false };
  let snapshot, media;
  try {
    snapshot = await refreshCatalog();
    Object.assign(entry, { revision: snapshot.revision, validation: snapshot.validation, catalogSaved: true });
    if (snapshot.changed) {
      try { await invalidateByTag('top2000-catalog'); }
      catch { entry.invalidationFailed = true; }
    }
  } catch (error) {
    entry.error = failureCode(error);
    entry.revision = error.revision ?? null;
    entry.validation = error.validation ?? null;
    snapshot = await getCatalog();
  }
  if (updateMedia) {
    try {
      media = await refreshMedia(snapshot.songs, start + 51000);
      entry.media = { saved: media.saved, updated: media.updated, issues: media.issues.length };
    } catch {
      entry.media = { saved: false, error: 'media_refresh_failed' };
    }
  }
  entry.completedAt = new Date().toISOString();
  const history = appendAttempt(await readCache(historyKey), entry);
  const recorded = await writeCache(historyKey, history, historyTtl);
  const saved = entry.catalogSaved && (!updateMedia || entry.media.saved) && recorded;
  console.info('Top 2000 refresh', JSON.stringify({ ...entry, recorded }));
  return { snapshot, saved, recorded, entry };
}

export async function runMaintenance(trigger, updateMedia = true) {
  if (pending) return null;
  pending = maintain(trigger, updateMedia).finally(() => { pending = undefined; });
  return pending;
}
