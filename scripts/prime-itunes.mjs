import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { artistKey, selectTrack, songKey, trackArtistKeys } from '../utils/itunesMatch.js';
import { cleanCatalogSong } from '../utils/textUtils.js';
import { mediaLinks, searchApple } from '../server/apple-media.js';
import { chartLink, chartRecordings, fetchChart } from '../server/chart-media.js';

const { values } = parseArgs({ options: {
  from: { type: 'string', default: '1' }, to: { type: 'string', default: 'Infinity' },
  import: { type: 'string', multiple: true }, charts: { type: 'string' },
} });
const file = new URL('../server/data/itunes.json.gz', import.meta.url);
const catalog = JSON.parse(gunzipSync(await readFile(new URL('../server/data/all-time.json.gz', import.meta.url)))).map(cleanCatalogSong);
let snapshot = { tracks: {}, unavailable: [] };
try { snapshot = JSON.parse(gunzipSync(await readFile(file))); } catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const unavailable = new Set(snapshot.unavailable ?? []);
const save = async () => {
  const ordered = {};
  for (const song of catalog) {
    const key = songKey(song.artist, song.title);
    if (snapshot.tracks[key]) ordered[key] = snapshot.tracks[key];
  }
  const temporary = new URL(file.href + '.tmp');
  await writeFile(temporary, gzipSync(JSON.stringify({ tracks: ordered, unavailable: [...unavailable] }), { level: 9 }));
  await rename(temporary, file);
};
const songs = catalog.filter(song => song.allTimeRank >= Number(values.from) && song.allTimeRank <= Number(values.to));
const years = [...new Set(songs.flatMap(s => Object.keys(s.rankings).filter(y => s.rankings[y])))].sort().reverse();
const charts = [];
for (const year of years) {
  const chart = values.charts ? JSON.parse(await readFile(join(values.charts, year + '.json'), 'utf8'))
    : await fetchChart(year, AbortSignal.timeout(20000));
  charts.push([year, chart]);
}
const find = chartRecordings(charts, unavailable);
const candidates = new Map();
for (const dir of values.import ?? []) {
  for (const name of (await readdir(dir)).filter(name => name.endsWith('.json')).sort()) {
    const data = JSON.parse(await readFile(join(dir, name), 'utf8'));
    for (const track of data.results ?? data) {
      if (!track.artistName || !track.trackName || !Number.isSafeInteger(track.trackId)) continue;
      for (const key of trackArtistKeys(track)) {
        if (!candidates.has(key)) candidates.set(key, new Map());
        const recordings = candidates.get(key);
        const previous = recordings.get(track.trackId);
        recordings.set(track.trackId, {
          ...previous, ...track,
          artworkUrl100: track.artworkUrl100 || previous?.artworkUrl100,
          previewUrl: track.previewUrl || previous?.previewUrl,
        });
      }
    }
  }
}

const today = Math.floor(Date.now() / 86400000);
let processed = 0;
try {
  for (const song of songs) {
    const key = songKey(song.artist, song.title), current = snapshot.tracks[key];
    const official = find(song);
    let id = current?.[0] ?? null, checked = current?.[3] ?? 0;
    let cover = chartLink(current?.[1], official?.coverUrl), preview = chartLink(current?.[2], official?.previewUrl);
    const apply = track => {
      const links = mediaLinks(track);
      if (!links) return;
      if (links.coverUrl && !unavailable.has(links.coverUrl)) cover = links.coverUrl;
      if (links.previewUrl && !unavailable.has(links.previewUrl)) preview = links.previewUrl;
      id = track.trackId;
    };
    if (unavailable.has(cover)) cover = null;
    if (unavailable.has(preview)) preview = null;
    if (!cover || !preview) {
      apply(selectTrack(song.artist, song.title, candidates.get(artistKey(song.artist))?.values() ?? []));
      if ((!cover || !preview) && today - checked >= 7) {
        const track = await searchApple(song, AbortSignal.timeout(15000));
        apply(track);
        checked = today;
        await sleep(3500);
      }
    }
    snapshot.tracks[key] = [id, cover, preview, cover && preview ? today : checked];
    if (++processed % 30 === 0) await save();
  }
} finally { await save(); }
console.log('Prepared ' + processed + ' catalog entries.');
