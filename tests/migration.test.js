import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { handleRequest } from '../server/api.js';
import { selectTrack, songKey } from '../utils/itunesMatch.js';
import { cleanArtist } from '../utils/textUtils.js';
import { calculateRankings } from '../server/rankings.js';

const base = 'https://test.example';
const run = (path, init = {}, env = {}) => handleRequest(new Request(base + path, init), env);

test('URL rewrites and legacy playlists serve the packaged catalog if Wikipedia is unavailable', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('Offline'); });
  const result = await run('/api/index?endpoint=data/all-time');
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('X-Catalog-Source'), 'bundled');
  const songs = await result.json();
  assert.equal(songs[0].title, 'Bohemian Rhapsody');
  assert.ok(songs.length > 4900);
  assert.equal((await (await run('/data/top2000')).json()).length, songs.length);
  const playlist = await (await run('/export/top2000-2025.json')).json();
  assert.equal(playlist.tracks.length, 2000);
  const expected = songs.filter(s => s.rankings['2025']).sort((a,b) => a.rankings['2025'] - b.rankings['2025']);
  assert.deepEqual(playlist.tracks.map(t => t.title), expected.map(s => s.title));
  const xml = await (await run('/api/export/soundiiz?year=2025&format=xspf')).text();
  assert.equal((xml.match(/<track>/g) ?? []).length, 2000);
  assert.equal((await run('/api/cron/refresh')).status, 401);
  assert.equal((await run('/api/data/all-time?force=true')).status, 401);
  assert.equal((await run('/api/index?endpoint=missing')).status, 404);
});

test('the 1500-entry threshold preserves current and previous all-time ranks', () => {
  const songs = Array.from({length: 1500}, (_, i) => ({
    id: String(i), rankings: { 2024: i + 1, 2025: i === 1499 ? null : i + 1 },
  }));
  assert.equal(calculateRankings(songs)[0].totalScore, 2000);
  songs.at(-1).rankings[2025] = 1500;
  const [first] = calculateRankings(songs);
  assert.equal(first.totalScore, 4000);
  assert.equal(first.previousAllTimeRank, 1);
});

test('metadata lookup is shared and verifies legacy browser submissions against Apple', async t => {
  let count = 0;
  const cover = 'https://is1-ssl.mzstatic.com/image/100x100bb.jpg';
  const audio = 'https://audio-ssl.itunes.apple.com/preview/example.m4a';
  t.mock.method(globalThis, 'fetch', async url => {
    count++;
    const title = new URL(url).searchParams.get('term').split(' ').at(-1);
    return Response.json({ results: [{ artistName: 'Queen', trackName: title, artworkUrl100: cover, previewUrl: audio }] });
  });
  const url = '/api/itunes?artist=Queen&title=One';
  const [a,b] = await Promise.all([run(url),run(url)]);
  assert.deepEqual(await a.json(), await b.json());
  const cached = await run('/itunes?artist=queen&title=one');
  assert.equal((await cached.json()).previewUrl, audio);
  assert.equal(count, 1);
  assert.ok(cached.headers.get('Vercel-CDN-Cache-Control'));
  const post = data => run('/itunes', { method:'POST', body:JSON.stringify({ artist:'Queen', title:'Two', ...data }) });
  assert.equal((await post({coverUrl:'https://example.org/invalid.jpg'})).status, 400);
  assert.equal((await post({coverUrl:cover,previewUrl:audio})).status, 200);
  assert.equal((await (await run('/api/itunes?artist=Queen&title=Two')).json()).previewUrl, audio);
  assert.equal(count, 2);
});

test('all six screenshot rows have artwork and audio when Apple is offline', async t => {
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async () => { requests++; throw new Error('Offline'); });
  const catalog = await (await run('/data/all-time')).json();
  const rows = catalog.filter(song => song.allTimeRank >= 508 && song.allTimeRank <= 513);
  assert.deepEqual(rows.map(song => song.artist), ['Venice', 'Enya', 'Paul Simon', 'Les Poppys', 'The Police', 'Joe Cocker']);
  assert.ok(rows[4].id.includes('police---the')); // Keep existing deep links.
  const { tracks } = JSON.parse(gunzipSync(readFileSync(new URL('../server/data/itunes.json.gz', import.meta.url))));
  const oldest = Math.min(...rows.map(song => tracks[songKey(song.artist, song.title)][3]));
  t.mock.method(Date, 'now', () => oldest * 86400000);
  requests = 0;
  for (const { artist, title } of rows) {
    const response = await run('/api/itunes?' + new URLSearchParams({ artist, title }));
    assert.equal(response.status, 200);
    const media = await response.json();
    assert.match(media.coverUrl, /^https:\/\/[^/]+\.mzstatic\.com\//);
    assert.ok(new URL(media.previewUrl).protocol === 'https:');
  }
  assert.equal(requests, 0);
});

test('recording matches respect the artist, alternative subtitles and live versions', () => {
  assert.equal(songKey('Police , The The&#32;Police', 'So Lonely'), songKey('The Police', 'So Lonely'));
  assert.equal(cleanArtist('Pogues , The The&#32;Pogues &amp; Kirsty MacColl'), 'The Pogues & Kirsty MacColl');
  const track = (artistName, trackName) => ({ artistName, trackName, artworkUrl100: 'art', previewUrl: 'preview' });
  const results = [track('Different Artist', 'Orinoco Flow'), track('Enya', 'Orinoco Flow (Live)'), track('Enya', 'Orinoco Flow')];
  assert.equal(selectTrack('Enya', 'Orinoco Flow (Sail Away)', results), results[2]);
  assert.equal(selectTrack('Enya', 'Orinoco Flow', results.slice(0, 2)), undefined);
  assert.equal(selectTrack('Artist', 'Suite (Part I)', [track('Artist', 'Suite (Part II)')]), undefined);
  assert.equal(selectTrack('Artist', 'Home (North)', [track('Artist', 'Home (South)')]), undefined);
});

test('an upstream failure is retried and a confirmed miss is cached', async t => {
  let count = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    count++;
    if (count === 1) throw new Error('Timeout');
    return Response.json({ results: [] });
  });
  const url = '/api/itunes?artist=Unlisted&title=Unmatched';
  const unavailable = await run(url);
  assert.equal(unavailable.status, 503);
  assert.ok(Number(unavailable.headers.get('Retry-After')) > 0);
  assert.match(unavailable.headers.get('Cache-Control'), /no-store/);
  assert.equal((await run(url)).status, 404);
  assert.equal((await run(url)).status, 404);
  assert.equal(count, 2);
});

test('OAuth keeps registered callback paths and refreshes tokens with a private response', async t => {
  const env = { SPOTIFY_CLIENT_ID:'test-client', SPOTIFY_CLIENT_SECRET:'fixture' };
  const entry = await handleRequest(new Request('https://top2000allertijden.nl/api/auth/spotify/login'), env);
  assert.equal(entry.headers.get('location'),'https://api.top2000allertijden.nl/auth/spotify/login');
  const login = await handleRequest(new Request(entry.headers.get('location')),env);
  const provider = new URL(login.headers.get('location'));
  assert.equal(provider.searchParams.get('redirect_uri'),'https://api.top2000allertijden.nl/auth/spotify/callback');
  const cb = new URL(provider.searchParams.get('redirect_uri'));
  cb.search = new URLSearchParams({ state:provider.searchParams.get('state'), code:'fixture' });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return Response.json({access_token:'sample',expires_in:3600}); });
  const refused = await handleRequest(new Request(cb),env);
  assert.match(refused.headers.get('location'),/error=/);
  assert.equal(calls,0);
  const ok = await handleRequest(new Request(cb, {headers: { cookie:login.headers.get('set-cookie').split(';')[0] }}),env);
  assert.equal(new URL(ok.headers.get('location')).origin,'https://top2000allertijden.nl');
  assert.match(new URL(ok.headers.get('location')).hash,/access_token=sample/);
  const refresh = await run('/api/auth/spotify/refresh',{method:'POST',body:JSON.stringify({refresh_token:'fixture'})},env);
  assert.equal((await refresh.json()).access_token,'sample');
  assert.match(refresh.headers.get('Cache-Control'),/no-store/);
  assert.equal(calls,2);
});
