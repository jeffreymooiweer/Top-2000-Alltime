import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { artistKey, searchTerm, selectTrack, songKey } from '../utils/itunesMatch.js';
import { mediaLinks } from '../server/itunes.js';

const { values } = parseArgs({ options: {
  from: { type: 'string', default: '1' }, to: { type: 'string', default: 'Infinity' },
  import: { type: 'string' },
} });
const file = new URL('../server/data/itunes.json.gz', import.meta.url);
const catalog = JSON.parse(gunzipSync(await readFile(new URL('../server/data/all-time.json.gz', import.meta.url))));
let tracks = {};
try { tracks = JSON.parse(gunzipSync(await readFile(file))).tracks; } catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const save = async () => {
  const temporary = new URL(file.href + '.tmp');
  await writeFile(temporary, gzipSync(JSON.stringify({ tracks }), { level: 9 }));
  await rename(temporary, file);
};
const today = Math.floor(Date.now() / 86400000);
let changed = 0;
const songs = catalog.filter(song => song.allTimeRank >= Number(values.from) && song.allTimeRank <= Number(values.to));

function record(song, candidates) {
  const best = selectTrack(song.artist, song.title, candidates);
  const links = mediaLinks(best);
  if (!links || !Number.isSafeInteger(best.trackId)) return;
  const key = songKey(song.artist, song.title);
  if (tracks[key]?.[1] && tracks[key]?.[2] && (!links.coverUrl || !links.previewUrl)) return;
  tracks[key] = [best.trackId, links.coverUrl, links.previewUrl, today];
  changed++;
}

if (values.import) {
  // Import saved responses from Apple's public NL search or bulk lookup API.
  const byArtist = new Map();
  for (const name of (await readdir(values.import)).filter(name => name.endsWith('.json')).sort()) {
    const data = JSON.parse(await readFile(join(values.import, name), 'utf8'));
    for (const track of data.results ?? data) {
      if (!track.artistName || !track.trackName || !track.trackId) continue;
      const key = artistKey(track.artistName);
      if (!byArtist.has(key)) byArtist.set(key, new Map());
      const candidates = byArtist.get(key);
      if (!candidates.has(track.trackId)) candidates.set(track.trackId, track);
    }
  }
  for (const song of songs) record(song, byArtist.get(artistKey(song.artist))?.values() ?? []);
} else {
  for (const song of songs) {
    const entry = tracks[songKey(song.artist, song.title)];
    if (entry && today - entry[3] < 30) continue;
    const params = new URLSearchParams({ term: searchTerm(song.artist, song.title), country: 'NL', media: 'music', entity: 'song', limit: '25' });
    const response = await fetch('https://itunes.apple.com/search?' + params, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) {
      await save();
      throw new Error('Apple returned ' + response.status + ' at rank ' + song.allTimeRank + '. Progress saved.');
    }
    const before = changed;
    record(song, (await response.json()).results);
    if (changed !== before && changed % 10 === 0) await save();
    await sleep(3500);
  }
}
await save();
console.log('Verified ' + changed + ' recordings; ' + Object.keys(tracks).length + ' in the bundled cache.');
