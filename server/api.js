import { packCatalog } from '../utils/compactCatalog.js';
import { timingSafeEqual } from 'node:crypto';
import { archiveResponse, isArchivePath } from './archive.js';
import { handleAuth } from './auth.js';
import { getCatalog } from './catalog.js';
import { catalogStatus, runMaintenance } from './maintenance.js';
import { catalogWithMedia, publicMedia } from './media-index.js';
import { acceptMetadata, getMetadata } from './itunes.js';
import { handleNews, handleAnalyze, handleYouTubeSearch } from './media.js';
import { exportPlaylist } from './playlists.js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function authorizeRefresh(request, env) {
  if (!env.CRON_SECRET) return false;
  const expected = Buffer.from('Bearer ' + env.CRON_SECRET);
  const actual = Buffer.from(request.headers.get('authorization') || '');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function cacheResponse(response, seconds, browserSeconds = 0) {
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex, follow');
  for (const [name, value] of Object.entries(cors)) headers.set(name, value);
  if (seconds && response.ok) {
    headers.set('Cache-Control', 'public, max-age=' + browserSeconds);
    headers.set('Vercel-CDN-Cache-Control', 'public, s-maxage=' + seconds + ', stale-while-revalidate=' + seconds);
  } else {
    headers.set('Cache-Control', 'private, no-store');
  }
  return new Response(response.body, { status: response.status, headers });
}

function methodNotAllowed(allow) {
  return cacheResponse(new Response(null, { status: 405, headers: { Allow: allow } }));
}

export async function handleRequest(request, env = process.env) {
  const url = new URL(request.url);
  // Depending on the runtime, a rewrite may expose the incoming or the resolved URL.
  const path = url.pathname === '/api/index' || url.pathname === '/api/index.js'
    ? '/' + (url.searchParams.get('endpoint') || '').replace(/^\/+/, '')
    : url.pathname.replace(/^\/api(?=\/|$)/, '');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method === 'HEAD') {
    const reply = await handleRequest(new Request(request.url, { headers: request.headers }), env);
    return new Response(null, { status: reply.status, headers: reply.headers });
  }
  try {
    if (isArchivePath(path) || path === '/legacy' || path === '/' || path === '/home') {
      if (request.method !== 'GET') return methodNotAllowed('GET, HEAD');
      return await archiveResponse(path, url.searchParams);
    }
    const auth = path.match(/^\/auth\/(spotify|youtube)\/(login|callback|refresh)$/);
    if (auth) {
      if (request.method !== 'GET' && !(auth[2] === 'refresh' && request.method === 'POST')) return methodNotAllowed(auth[2] === 'refresh' ? 'GET, POST' : 'GET');
      return cacheResponse(await handleAuth(request, auth[1], auth[2], env));
    }
    if (path === '/itunes' && request.method === 'POST') return cacheResponse(await acceptMetadata(request));
    if (request.method !== 'GET') return methodNotAllowed('GET, HEAD');
    if (path === '/cron/refresh' || (['/data/all-time','/data/top2000'].includes(path) && url.searchParams.get('force') === 'true')) {
      if (!authorizeRefresh(request, env)) return cacheResponse(new Response('Unauthorized', { status: 401 }));
      const full = path === '/cron/refresh';
      const automatic = full && /^vercel-cron\//i.test(request.headers.get('user-agent') || '');
      const result = await runMaintenance(automatic ? 'cron' : 'manual', full);
      if (!result) return cacheResponse(new Response('Refresh already running', { status: 409 }));
      const { snapshot, entry, recorded, saved } = result;
      if (!full && saved) return cacheResponse(Response.json(snapshot.songs));
      return cacheResponse(Response.json({ count: snapshot.songs.length, updatedAt: snapshot.updatedAt, saved, recorded, ...entry },
        { status: saved ? 200 : 503 }));
    }
    if (path === '/data/status') {
      return cacheResponse(Response.json(await catalogStatus(url.searchParams.get('missing') === '1')), 60);
    }
    if (path === '/data/media') {
      return cacheResponse(Response.json(await publicMedia(url.searchParams.get('changes') === '1')), 900, 300);
    }
    if (path === '/data/catalog') {
      const snapshot = await getCatalog();
      const catalog = packCatalog(await catalogWithMedia(snapshot.songs));
      return cacheResponse(Response.json(catalog, { headers: { 'X-Catalog-Source': snapshot.source, 'Vercel-Cache-Tag': 'top2000-catalog' } }), 900, 900);
    }
    if (path === '/data/all-time' || path === '/data/top2000') {
      const snapshot = await getCatalog();
      const songs = url.searchParams.get('media') === '1' ? await catalogWithMedia(snapshot.songs) : snapshot.songs;
      return cacheResponse(Response.json(songs, { headers: { 'X-Catalog-Source': snapshot.source, 'Vercel-Cache-Tag': 'top2000-catalog' } }), 900, 300);
    }
    const file = path.match(/^\/export\/top2000-(all-time|Allertijden|\d{4})\.(json|xspf)$/);
    if (file || path === '/export/soundiiz') {
      const year = file?.[1] || url.searchParams.get('year') || 'all-time';
      const format = file?.[2] || url.searchParams.get('format') || 'xspf';
      if (!/^(all-time|Allertijden|\d{4})$/.test(year) || !['json','xspf'].includes(format)) return cacheResponse(new Response('Invalid export', { status: 400 }));
      const snapshot = await getCatalog();
      return cacheResponse(exportPlaylist(snapshot.songs, cors, year, format), 900);
    }
    if (path === '/news') {
      const feed = await handleNews(cors);
      return cacheResponse(feed, feed.headers.get('X-Cache') === 'STALE' ? 60 : 900, 60);
    }
    if (['/itunes','/analyze','/youtube/search'].includes(path)) {
      const artist = url.searchParams.get('artist')?.trim(), title = url.searchParams.get('title')?.trim();
      if (!artist || !title || artist.length > 300 || title.length > 300) return cacheResponse(new Response('Invalid artist or title', { status: 400 }));
      if (path === '/itunes') return cacheResponse(await getMetadata(artist, title), 86400, 3600);
      if (path === '/analyze') return cacheResponse(await handleAnalyze(artist, title, env, cors), 86400);
      return cacheResponse(await handleYouTubeSearch(artist, title, env, cors), 86400);
    }
    return cacheResponse(new Response('Not found', { status: 404 }));
  } catch {
    return cacheResponse(Response.json({ error: 'Upstream service unavailable' }, { status: 502 }));
  }
}
