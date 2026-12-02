import { withArchivePaths } from './archivePaths.js';

export function catalogYears(songs) {
  const years = new Set();
  for (const song of songs) {
    for (const year of Object.keys(song.rankings)) {
      if (/^\d{4}$/.test(year)) years.add(year);
    }
  }
  return [...years].sort().reverse();
}

// The year and immutable media-page dictionaries are shared by every track.
export function packCatalog(songs) {
  const years = catalogYears(songs);
  const pages = new Map();
  const tracks = withArchivePaths(songs).map(song => {
    const positions = years.map(year => {
      const rank = song.rankings[year];
      return rank === undefined ? -1 : rank ?? 0;
    });
    let media;
    if (song.mediaPage) {
      if (!pages.has(song.mediaPage)) pages.set(song.mediaPage, pages.size);
      media = pages.get(song.mediaPage);
    } else {
      media = [song.coverUrl ?? null, song.previewUrl ?? null];
    }
    const row = [song.id, song.artist, song.title, song.releaseYear, song.totalScore,
      song.allTimeRank, song.previousAllTimeRank ?? null, positions, media];
    if (song.archivePath) row.push(song.archivePath);
    return row;
  });
  return { years, pages: [...pages.keys()], tracks };
}

export function unpackCatalog({ years, pages, tracks }) {
  if (!Array.isArray(years) || !years.length || !Array.isArray(pages) || !tracks?.length) {
    throw new Error('Empty or invalid catalog');
  }
  const songs = tracks.map(([id, artist, title, releaseYear, totalScore, allTimeRank, previous, positions, media, archivePath]) => {
    const rankings = {};
    for (let i = 0; i < years.length; i++) {
      if (positions[i] !== -1) rankings[years[i]] = positions[i] || null;
    }
    const song = { id, artist, title, releaseYear, totalScore, allTimeRank, rankings };
    if (previous != null) song.previousAllTimeRank = previous;
    if (Array.isArray(media)) [song.coverUrl, song.previewUrl] = media;
    else song.mediaPage = pages[media];
    if (archivePath) song.archivePath = archivePath;
    return song;
  });
  return { songs, years };
}
