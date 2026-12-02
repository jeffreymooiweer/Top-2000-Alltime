import { cachedMedia, cachedRow } from './media-index.js';
import { songKey } from '../utils/itunesMatch.js';
import { mediaLinks } from './apple-media.js';

export async function getMetadata(artist, title) {
  const row = cachedRow(await cachedMedia(), songKey(artist, title));
  if (!row || (!row[1] && !row[2])) return new Response(null, { status: 404 });
  return Response.json({ coverUrl: row[1], previewUrl: row[2] });
}

export async function acceptMetadata(request) {
  let data;
  try { data = await request.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }
  const { artist, title, coverUrl, previewUrl } = data ?? {};
  if (![artist, title].every(value => typeof value === 'string' && value.trim() && value.length <= 300)) {
    return new Response('Invalid song', { status: 400 });
  }
  const valid = mediaLinks({ artworkUrl100: coverUrl, previewUrl });
  if (!valid || (coverUrl && !valid.coverUrl) || (previewUrl && !valid.previewUrl)) return new Response('Invalid media URL', { status: 400 });
  // A legacy client can confirm a published entry, but cannot overwrite it.
  const verified = await getMetadata(artist, title);
  return Response.json({ success: verified.ok }, { status: verified.status });
}
