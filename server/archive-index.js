import { artistPath, announcedEdition, comparisonPath, firstEdition, pagePath, slug, songPath, withArchivePaths, yearPath } from '../utils/archivePaths.js';
import { getCatalog } from './catalog.js';

export const pageSize = 100;
export const hubs = ['/', '/allertijden', '/jaarlijsten', '/artiesten', '/statistieken', '/over-de-lijst'];

export function buildArchive(songs) {
  const rows = withArchivePaths(songs).slice().sort((a, b) => a.allTimeRank - b.allTimeRank);
  const recordings = new Map(), ids = new Map(), artists = new Map(), editions = new Map(), letters = new Map();
  for (const song of rows) {
    recordings.set(songPath(song), song);
    ids.set(song.id, song);
    const path = artistPath(song.artist);
    if (!artists.has(path)) artists.set(path, { name: song.artist, path, songs: [] });
    artists.get(path).songs.push(song);
    for (const [year, rank] of Object.entries(song.rankings)) {
      if (!Number.isInteger(rank) || rank < 1 || rank > 2000) continue;
      if (!editions.has(year)) editions.set(year, new Map());
      const ranks = editions.get(year);
      ranks.set(rank, ranks.has(rank) ? null : song);
    }
  }
  // An upstream table can contain some positions before the full edition is published.
  for (const [year, ranks] of editions) {
    if (ranks.size !== 2000 || [...ranks.values()].includes(null)) { editions.delete(year); continue; }
    editions.set(year, Array.from({ length: 2000 }, (_, i) => ranks.get(i + 1)));
  }
  const years = [...editions.keys()].sort().reverse();
  for (const artist of [...artists.values()].sort((a,b) => a.name.localeCompare(b.name, 'nl'))) {
    const first = slug(artist.name)[0];
    const letter = /[a-z]/.test(first) ? first : '0-9';
    if (!letters.has(letter)) letters.set(letter, []);
    letters.get(letter).push(artist);
    artist.letter = letter;
  }
  const latest = years[0];
  const featured = Math.max(Number(latest) || 0, announcedEdition);
  return { rows, recordings, ids, artists, editions, years, letters, latest, featured };
}

export function hasEditionComparison(index) {
  return index.editions.has(firstEdition) && Number(index.latest) > Number(firstEdition);
}

let cached, version, expires = 0, pending;
export async function currentArchive() {
  if (cached && Date.now() < expires) return cached;
  pending ??= getCatalog().then(snapshot => {
    const nextVersion = snapshot.updatedAt || 'bundled';
    if (!cached || version !== nextVersion) cached = buildArchive(snapshot.songs);
    version = nextVersion;
    expires = Date.now() + 60000;
    return cached;
  }).finally(() => { pending = undefined; });
  return pending;
}

function pages(path, count) {
  return Array.from({ length: Math.ceil(count / pageSize) }, (_, i) => pagePath(path, i + 1));
}

export function sitemapGroups(index) {
  const charts = index.years.flatMap(year => pages(yearPath(year), index.editions.get(year).length));
  if (!index.editions.has(String(index.featured))) charts.unshift(...pages(yearPath(index.featured), 2000));
  return {
    overzichten: [...hubs, ...(hasEditionComparison(index) ? [comparisonPath] : []), ...pages('/allertijden', index.rows.length).slice(1), ...[...index.letters.keys()].sort().map(letter => '/artiesten/' + letter)],
    jaarlijsten: charts,
    artiesten: [...index.artists.keys()],
    nummers: [...index.recordings.keys()],
  };
}
