import { setTimeout as sleep } from 'node:timers/promises';
import { cachedMedia, cachedRow, mediaChanges, saveMediaChanges } from './media-index.js';
import { chartLink, chartRecordings, fetchChart } from './chart-media.js';
import { lookupApple, mediaLinks, searchApple } from './apple-media.js';
import { songKey } from '../utils/itunesMatch.js';

let inFlight;

// Retain working links when a source is temporarily unavailable or omits one field.
export function withRecording(previous, track, day, unavailable) {
  const links = mediaLinks(track);
  const cover = links?.coverUrl && !unavailable.has(links.coverUrl) ? links.coverUrl : previous?.[1] ?? null;
  const preview = links?.previewUrl && !unavailable.has(links.previewUrl) ? links.previewUrl : previous?.[2] ?? null;
  return [links ? track.trackId : previous?.[0] ?? null, cover, preview, day];
}

export async function refreshMedia(songs, deadline = Date.now() + 42000) {
  if (inFlight) return inFlight;
  inFlight = refresh(songs, deadline).finally(() => { inFlight = undefined; });
  return inFlight;
}

async function refresh(songs, deadline) {
  const index = await cachedMedia(), changed = {}, issues = [];
  const day = Math.floor(Date.now() / 86400000);
  const items = songs.map(song => [songKey(song.artist, song.title), song]);
  const years = [...new Set(songs.flatMap(s => Object.keys(s.rankings).filter(y => s.rankings[y])))].map(Number).sort((a,b) => a-b);
  const signal = () => AbortSignal.timeout(Math.max(1, Math.min(7500, deadline - Date.now())));
  const available = () => Date.now() < deadline - 1200;
  const rowFor = key => changed[key] ?? cachedRow(index, key);
  const retired = Object.fromEntries(Object.entries(index.changes.retired ?? {}).filter(([, checked]) => day - checked < 90));
  const unavailable = new Set([...index.base.unavailable, ...Object.keys(retired)]);

  // The newest edition supplies new entries immediately. Revisit one historical edition each day.
  const editions = [];
  for (const year of new Set([years.at(-1), years[day % years.length]])) {
    if (!year || !available()) break;
    try { editions.push([year, await fetchChart(year, signal())]); }
    catch (error) { issues.push(error.message); }
  }
  if (editions.length) {
    const find = chartRecordings(editions, unavailable);
    for (const [key, song] of items) {
      const current = rowFor(key);
      const official = find(song);
      if (!official) continue;
      const cover = chartLink(current?.[1], official.coverUrl), preview = chartLink(current?.[2], official.previewUrl);
      if (!current || cover !== current[1] || preview !== current[2]) changed[key] = [current?.[0] ?? null, cover, preview, current?.[3] ?? 0];
    }
  }

  // Check a rotating set of previously published links. A temporary outage never removes a recording.
  let healthCursor = index.changes.healthCursor || 0;
  const limit = Math.min(60, items.length);
  for (let offset = 0; offset < limit && Date.now() < deadline - 25000; offset += 6) {
    const keys = Array.from({ length: Math.min(6, limit - offset) }, (_, i) => items[(healthCursor + i) % items.length][0]);
    await Promise.all(keys.map(async key => {
      if (!cachedRow(index, key)) return;
      const row = rowFor(key), next = [...row];
      await Promise.all([1, 2].map(async field => {
        if (!row[field]) return;
        try {
          const response = await fetch(row[field], { method: 'HEAD', signal: AbortSignal.timeout(2200) });
          if (response.status === 404 || response.status === 410) {
            next[field] = null;
            next[3] = 0;
            unavailable.add(row[field]);
            retired[row[field]] = day;
          }
        } catch { /* Retry this link on a later pass. */ }
      }));
      if (row[1] !== next[1] || row[2] !== next[2]) changed[key] = next;
    }));
    healthCursor = (healthCursor + keys.length) % items.length;
  }

  let cursor = index.changes.cursor || 0;
  const recordings = items.filter(([key]) => Number.isSafeInteger(rowFor(key)?.[0]));
  try {
    let lastCall = 0;
    async function paceApple() {
      const wait = Math.max(0, lastCall + 3500 - Date.now());
      if (Date.now() + wait >= deadline - 1500) return false;
      if (wait) await sleep(wait);
      lastCall = Date.now();
      return true;
    }
    if (recordings.length && available() && await paceApple()) {
      const batch = Array.from({ length: Math.min(150, recordings.length) }, (_, i) => recordings[(cursor + i) % recordings.length][0]);
      const results = await lookupApple([...new Set(batch.map(key => rowFor(key)[0]))], signal());
      const byId = new Map(results.map(track => [track.trackId, track]));
      for (const key of batch) {
        const previous = rowFor(key), track = byId.get(previous[0]);
        if (track) {
          const next = withRecording(previous, track, previous[3], unavailable);
          if (previous[1] !== next[1] || previous[2] !== next[2]) changed[key] = next;
        }
      }
      cursor = (cursor + batch.length) % recordings.length;
    }
    const missing = items.filter(([key]) => {
      const row = rowFor(key);
      return !row || ((!row[1] || !row[2]) && day - row[3] >= 7);
    }).sort(([a, first], [b, second]) =>
      Number(!second.previousAllTimeRank) - Number(!first.previousAllTimeRank) ||
      (rowFor(a)?.[3] ?? -1) - (rowFor(b)?.[3] ?? -1));
    for (const [key, song] of missing.slice(0, 7)) {
      if (!available() || !await paceApple()) break;
      const track = await searchApple(song, signal());
      changed[key] = withRecording(rowFor(key), track, day, unavailable);
    }
  } catch (error) { issues.push(error.message); }

  const latest = await mediaChanges();
  for (const row of Object.values(changed)) row[4] = day;
  const recentRetirements = Object.fromEntries(Object.entries({ ...latest.retired, ...retired }).filter(([, checked]) => day - checked < 90));
  const saved = await saveMediaChanges({ cursor, healthCursor, retired: recentRetirements, entries: { ...index.changes.entries, ...latest.entries, ...changed } });
  return { saved, updated: Object.keys(changed).length, issues };
}
