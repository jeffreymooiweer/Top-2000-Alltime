import { searchTerm, selectTrack } from '../utils/itunesMatch.js';

function appleUrl(value, artwork) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const allowed = url.hostname.endsWith('.mzstatic.com') ||
      (!artwork && (url.hostname.endsWith('.itunes.apple.com') || url.hostname.endsWith('.music.apple.com')));
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && allowed ? url.href : null;
  } catch {
    return null;
  }
}

export function mediaLinks(track) {
  const cover = appleUrl(track?.artworkUrl100, true);
  const previewUrl = appleUrl(track?.previewUrl, false);
  return cover || previewUrl ? { coverUrl: cover?.replace(/\/100x100(?=[a-z.])/i, '/600x600') ?? null, previewUrl } : null;
}

async function appleRequest(path, params, signal) {
  const response = await fetch('https://itunes.apple.com/' + path + '?' + new URLSearchParams(params), { signal });
  if (!response.ok) throw new Error('Apple ' + path + ': ' + response.status);
  const data = await response.json();
  if (!Array.isArray(data.results)) throw new Error('Incomplete Apple response');
  return data.results;
}

export async function searchApple(song, signal) {
  const params = { term: searchTerm(song.artist, song.title), media: 'music', entity: 'song', country: 'NL', limit: '30' };
  const tracks = await appleRequest('search', params, signal);
  return selectTrack(song.artist, song.title, tracks);
}

export async function lookupApple(ids, signal) {
  return appleRequest('lookup', { id: ids.join(','), country: 'NL' }, signal);
}
