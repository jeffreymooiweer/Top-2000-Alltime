import { cleanArtist, decodeHtmlEntities } from './textUtils.js';

export function songKey(artist, title) {
  return JSON.stringify([cleanArtist(artist).toLowerCase(), decodeHtmlEntities(title).toLowerCase()]);
}

function fold(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function artistKey(name) {
  const key = fold(cleanArtist(name)).replace(/^(the|les|de|het) /, '');
  return key === 'zucchero fornaciari' ? 'zucchero' : key;
}

function shortTitle(title) {
  const firstDash = title.search(/\s+[-–—]\s+/u);
  const main = firstDash > 0 ? title.slice(0, firstDash) : title;
  return main.replace(/(?:\s*\([^()]*\)|\s*\[[^\]]*\])+$/u, '').trim() || title;
}

export function searchTerm(artist, title) {
  return cleanArtist(artist) + ' ' + shortTitle(decodeHtmlEntities(title));
}

function version(title) {
  const annotations = title.slice(shortTitle(title).length);
  return fold(annotations).match(/\b(live|acoustic|unplugged|instrumental|karaoke|remix|tribute|demo|re recorded|(?:part|pt|deel|vol|volume) (?:[0-9]+|[ivxlcdm]+))\b/g)?.join(' ') || '';
}

export function selectTrack(artist, title, tracks) {
  const expectedArtist = artistKey(artist);
  const expectedTitle = decodeHtmlEntities(title);
  const full = fold(expectedTitle);
  const base = fold(shortTitle(expectedTitle));
  const requestedVersion = version(expectedTitle);
  let best;
  let bestScore = -1;
  for (const track of tracks) {
    if (!track.artistName || !track.trackName || (!track.artworkUrl100 && !track.previewUrl)) continue;
    if (artistKey(track.artistName) !== expectedArtist || version(track.trackName) !== requestedVersion) continue;
    const candidate = fold(track.trackName);
    const candidateBase = fold(shortTitle(track.trackName));
    if (candidate !== full && candidateBase !== base) continue;
    if (candidate !== full && candidate !== base && candidateBase !== full) {
      // Two different subtitles can denote different songs or movements.
      const neutral = /\b(remaster(?:ed)?|version|edit|mono|stereo)\b/;
      const expectedSuffix = fold(expectedTitle.slice(shortTitle(expectedTitle).length));
      const candidateSuffix = fold(track.trackName.slice(shortTitle(track.trackName).length));
      if (!requestedVersion && !neutral.test(expectedSuffix) && !neutral.test(candidateSuffix)) continue;
    }
    const score = (track.previewUrl && track.artworkUrl100 ? 4 : 0) +
      (candidate === full ? 2 : candidate === base ? 1 : 0);
    if (score > bestScore) {
      best = track;
      bestScore = score;
    }
  }
  return best;
}
