import { cleanArtist, decodeHtmlEntities } from './textUtils.js';

export function songKey(artist, title) {
  return JSON.stringify([cleanArtist(artist).toLowerCase(), decodeHtmlEntities(title).toLowerCase()]);
}

function fold(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const artistAliases = new Map([
  ['adamo', 'salvatore adamo'], ['nilsson', 'harry nilsson'], ['zucchero fornaciari', 'zucchero'],
]);

export function artistKey(name) {
  const cleaned = cleanArtist(name).replace(/p!nk/ig, 'Pink').replace(/(?<=\p{L})[.*](?=\p{L}(?:[.*\s]|$))/gu, '').replace(/(?<=\p{L})\.(?=\s|$)/gu, '');
  const credits = cleaned.split(/\s+(?:&|\+|ft\.?|feat\.?|featuring|with|met|and|en)\s+|,\s+(?=[^,]+(?:,| & |$))/i)
    .map(credit => fold(credit).replace(/^(the|les|de|het) /, '')).filter(Boolean);
  return credits.map(credit => artistAliases.get(credit) ?? credit).sort().join(' and ');
}

export function trackArtistKeys(track) {
  const primary = artistKey(track.artistName);
  const feature = track.trackName.match(/[(\[](?:duet\s+)?(?:feat(?:uring)?\.?|ft\.?|with|met)\s+([^()[\]]+)/i);
  return feature ? [primary, artistKey(track.artistName + ' & ' + feature[1])] : [primary];
}

function titleWords(title) {
  let name = title.replace(/['’](\d{2})\b/g, (_, year) => (Number(year) >= 50 ? '19' : '20') + year);
  name = name.replace(/[(\[]((?:19|20)\d{2}) (?:version|versie)[)\]]/gi, '$1');
  const roman = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
  return fold(name).replace(/\b(?:pt|part|deel) (\d+)$/u, 'part $1')
    .replace(/\b(ii|iii|iv|v|vi|vii|viii|ix|x)$/u, (_, number) => 'part ' + roman[number]);
}

function withoutArticles(text) {
  if (text.split(' ').length < 4) return text;
  return text.replace(/\b(the|la|le|les) /g, '').trim();
}

function shortTitle(title) {
  const firstDash = title.search(/\s+[-–—]\s+/u);
  const main = firstDash > 0 ? title.slice(0, firstDash) : title;
  return main.replace(/(?:\s*\([^()]*\)|\s*\[[^\]]*\])+$/u, '').trim() || title;
}

export function searchTerm(artist, title) {
  return cleanArtist(artist).split(/\s+(?:ft\.?|feat\.?|featuring)\s+/i)[0] + ' ' + shortTitle(decodeHtmlEntities(title));
}

function version(title) {
  const annotations = title.slice(shortTitle(title).length);
  return fold(annotations).match(/\b(live|acoustic|unplugged|instrumental|karaoke|remix|tribute|demo|re recorded|(?:part|pt|deel|vol|volume) (?:[0-9]+|[ivxlcdm]+))\b/g)?.join(' ') || '';
}

export function selectTrack(artist, title, tracks) {
  const expectedArtist = artistKey(artist);
  const expectedTitle = decodeHtmlEntities(title);
  const parts = expectedTitle.split('/').map(part => part.trim());
  const medley = parts.length === 2 && parts.every(Boolean);
  const candidates = medley ? Array.from(tracks) : tracks;
  const full = titleWords(expectedTitle);
  const base = titleWords(shortTitle(expectedTitle));
  const primary = artist.split(/\s+(?:ft\.?|feat\.?|featuring)\s+/i)[0];
  const requestedVersion = version(expectedTitle);
  let best;
  let bestScore = -1;
  for (const track of candidates) {
    if (!track.artistName || !track.trackName || (!track.artworkUrl100 && !track.previewUrl)) continue;
    const credits = trackArtistKeys(track);
    if (!credits.includes(expectedArtist) && !(primary !== artist && credits[0] === artistKey(primary))) continue;
    if (version(track.trackName) !== requestedVersion) continue;
    const candidate = titleWords(track.trackName);
    const candidateBase = titleWords(shortTitle(track.trackName));
    const articleMatch = withoutArticles(candidate) === withoutArticles(full);
    if (candidate !== full && candidateBase !== base && !articleMatch) continue;
    if (candidate !== full && candidate !== base && candidateBase !== full && !articleMatch) {
      // Two different subtitles can denote different songs or movements.
      const neutral = /\b(remaster(?:ed)?|version|edit|mono|stereo)\b/;
      const expectedSuffix = fold(expectedTitle.slice(shortTitle(expectedTitle).length));
      const candidateSuffix = fold(track.trackName.slice(shortTitle(track.trackName).length));
      if (!requestedVersion && !neutral.test(expectedSuffix) && !neutral.test(candidateSuffix)) continue;
    }
    const score = (credits.includes(expectedArtist) ? 1 : 0) + (track.previewUrl && track.artworkUrl100 ? 4 : 0) +
      (candidate === full ? 2 : candidate === base ? 1 : 0);
    if (score > bestScore) {
      best = track;
      bestScore = score;
    }
  }
  if (best || !medley) return best;
  // Some releases split a medley into consecutive tracks on the same disc.
  const first = [], second = [];
  for (const track of candidates) {
    if (!track.collectionId || !Number.isInteger(track.trackNumber) || !Number.isInteger(track.discNumber)) continue;
    if (selectTrack(artist, parts[0], [track])) first.push(track);
    if (selectTrack(artist, parts[1], [track])) second.push(track);
  }
  return first.find(start => second.some(end => end.collectionId === start.collectionId &&
    end.discNumber === start.discNumber && end.trackNumber === start.trackNumber + 1));
}
