export const siteOrigin = 'https://top2000allertijden.nl';
export const homeTitle = 'Top 2000 Allertijden | Ranglijst en jaarlijsten sinds 1999';
export const homeDescription = 'Alle edities van de NPO Radio 2 Top 2000 sinds 1999 tellen mee voor één ranglijst. Zoek je favoriete plaat en vergelijk de noteringen per jaar.';
export const announcedEdition = 2026;

export function slug(value) {
  const clean = value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[øßæœł]/g, char => ({ ø: 'o', ß: 'ss', æ: 'ae', œ: 'oe', ł: 'l' })[char])
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return clean || Array.from(value, char => char.codePointAt(0).toString(16)).join('-');
}

export function songPath(song) {
  return song.archivePath || '/nummer/' + slug(song.artist) + '/' + slug(song.title);
}

// Resolve colliding titles identically in the interactive list and the archive.
export function withArchivePaths(songs) {
  const paths = new Map(), duplicates = new Set();
  for (const song of songs) {
    const path = songPath(song);
    if (paths.has(path)) duplicates.add(path);
    paths.set(path, song.id);
  }
  if (!duplicates.size) return songs;
  return songs.map(song => {
    const path = songPath(song);
    const suffix = Array.from(song.id, char => char.codePointAt(0).toString(16)).join('-');
    return duplicates.has(path) ? { ...song, archivePath: path + '--' + suffix } : song;
  });
}

export function artistPath(artist) { return '/artiest/' + slug(artist); }
export function yearPath(year) { return '/top-2000/' + year; }
export function pagePath(path, page) { return page === 1 ? path : path + '/pagina/' + page; }
