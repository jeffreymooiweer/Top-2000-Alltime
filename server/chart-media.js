import { artistKey } from '../utils/itunesMatch.js';
import { decodeHtmlEntities } from '../utils/textUtils.js';

const imageHosts = new Set(['npo-artistdb.b-cdn.net', 'cms-assets.nporadio.nl', 'i.scdn.co', 'e-cdns-images.dzcdn.net']);
const audioHosts = new Set(['assets.stemtool.npox.nl', 'p.scdn.co']);

function mediaUrl(value, hosts, unavailable) {
  if (!value || unavailable.has(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && hosts.has(url.hostname) ? url.href : null;
  } catch { return null; }
}

function titleKey(text) {
  return decodeHtmlEntities(text).replace(/\s*\((?:albumversie|album version|single version|singleversie)\)\s*$/i, '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
}

function similarTitle(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const pairs = new Map();
  for (let i = 1; i < a.length; i++) {
    const pair = a.slice(i - 1, i + 1);
    pairs.set(pair, (pairs.get(pair) || 0) + 1);
  }
  let common = 0;
  for (let i = 1; i < b.length; i++) {
    const pair = b.slice(i - 1, i + 1), left = pairs.get(pair) || 0;
    if (left) { common++; pairs.set(pair, left - 1); }
  }
  return 2 * common / (a.length + b.length - 2) >= 0.8;
}

function credits(text) {
  return new Set(artistKey(text).split(' ').filter(word => !['and','the','feat','ft','featuring','en'].includes(word)));
}

export function chartLink(previous, offered) {
  if (!offered) return previous ?? null;
  if (!previous) return offered;
  const host = new URL(previous).hostname;
  return imageHosts.has(host) || audioHosts.has(host) ? offered : previous;
}

export async function fetchChart(year, signal) {
  const slug = (year >= 2024 ? 'npo-radio-2-' : '') + 'top-2000-van-' + year + '-12-25';
  const response = await fetch('https://www.nporadio2.nl/api/charts/' + slug, { signal });
  if (!response.ok) throw new Error('NPO chart ' + year + ': ' + response.status);
  const chart = await response.json();
  if (!chart.chartDate?.startsWith(String(year)) || chart.positions?.length !== 2000) throw new Error('Incomplete NPO chart ' + year);
  return chart;
}

// Charts are supplied newest first so a track can also inherit a link from an older edition.
export function chartRecordings(editions, unavailable = new Set()) {
  const positions = new Map(), tracks = new Map(), byName = new Map();
  for (const [year, chart] of editions) {
    const ranks = new Map();
    for (const { position, track } of chart.positions) {
      if (!track?.artist || !track.title || !Number.isInteger(position?.current)) continue;
      const artist = artistKey(track.artist), title = titleKey(track.title), key = JSON.stringify([artist, title]);
      const id = track.id || key;
      ranks.set(position.current, id);
      if (!tracks.has(id)) tracks.set(id, { id, names: new Map(), coverUrl: null, previewUrl: null });
      const recording = tracks.get(id);
      if (!recording.names.has(key)) recording.names.set(key, { artist, title, credits: credits(track.artist), displayArtist: track.artist, displayTitle: track.title });
      if (!byName.has(key)) byName.set(key, recording);
      recording.coverUrl ??= mediaUrl(track.coverUrl, imageHosts, unavailable);
      recording.previewUrl ??= mediaUrl(track.previewUrl, audioHosts, unavailable);
    }
    positions.set(String(year), ranks);
  }

  return function findRecording(song) {
    const artist = artistKey(song.artist), title = titleKey(song.title), names = credits(song.artist);
    const votes = new Map();
    for (const [year, rank] of Object.entries(song.rankings)) {
      const id = positions.get(year)?.get(rank);
      if (id) votes.set(id, (votes.get(id) || 0) + 1);
    }
    for (const [id, count] of [...votes].sort((a,b) => b[1] - a[1])) {
      const track = tracks.get(id);
      for (const name of track.names.values()) {
        const sameArtist = artist === name.artist, sameTitle = title === name.title;
        const sharedCredit = [...names].some(credit => name.credits.has(credit));
        if ((sameTitle && (sameArtist || sharedCredit)) ||
            (sameArtist && similarTitle(title, name.title)) ||
            (count >= 2 && (sameArtist || sameTitle || (sharedCredit && similarTitle(title, name.title))))) return track;
      }
    }
    return byName.get(JSON.stringify([artist, title]));
  };
}
