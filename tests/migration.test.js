import test from 'node:test';
import assert from 'node:assert/strict';
import { cachedMedia, catalogWithMedia } from '../server/media-index.js';
import { chartRecordings } from '../server/chart-media.js';
import { refreshMedia } from '../server/refresh-media.js';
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

test('only a full permutation of 1 through 2000 can change the all-time scores', () => {
  const songs = Array.from({ length: 2000 }, (_, i) => ({
    id: String(i), rankings: { 2025: i + 1, 2026: i + 1 },
  }));
  const [first] = calculateRankings(songs);
  assert.equal(first.totalScore, 4000);
  assert.equal(first.previousAllTimeRank, 1);
  for (const rank of [null, 1, 0, 2001, 1.5, '2000']) {
    songs.at(-1).rankings[2026] = rank;
    assert.throws(() => calculateRankings(songs), /invalid edition 2026/);
  }
  for (let i = 1500; i < 2000; i++) songs[i].rankings[2026] = null;
  assert.throws(() => calculateRankings(songs), /invalid edition 2026/);
});

test('all catalog entries have a published result without contacting an upstream service', async t => {
  let searches = 0;
  t.mock.method(globalThis, 'fetch', async () => { searches++; throw new Error('Offline'); });
  const catalog = await (await run('/api/data/all-time?media=1')).json();
  const published = await (await run('/api/data/media')).json();
  const { base } = await cachedMedia();
  const pages = new Map([...base.pages].map(([hash, body]) => [hash, JSON.parse(body)]));
  const screenshotRows = catalog.filter(song => song.allTimeRank >= 508 && song.allTimeRank <= 513);
  assert.equal(screenshotRows.length, 6);
  assert.ok(catalog.some(song => song.artist === 'The Police' && song.id.includes('police---the'))); // Preserve existing deep links.
  for (const song of screenshotRows) assert.ok(published[songKey(song.artist, song.title)].every(Boolean));
  for (const song of catalog) {
    const key = songKey(song.artist, song.title);
    const media = published[key];
    assert.ok(Array.isArray(media), 'Missing cache entry at rank ' + song.allTimeRank);
    assert.ok(base.tracks[key][3] > 0, 'Unchecked recording at rank ' + song.allTimeRank);
    if (song.allTimeRank <= 20) assert.equal(song.mediaPage, undefined);
    const displayed = song.mediaPage ? pages.get(song.mediaPage)[key] : [song.coverUrl, song.previewUrl];
    assert.deepEqual(displayed, media);
  }
  assert.equal(Object.keys(published).length, catalog.length);
  assert.equal(searches, 0);
});

test('legacy clients read the cache even when it is old and cannot replace a recording', async t => {
  let searches = 0;
  t.mock.method(globalThis, 'fetch', async () => { searches++; throw new Error('Offline'); });
  const today = Date.now();
  t.mock.method(Date, 'now', () => today + 365 * 86400000);
  const get = () => run('/api/itunes?artist=The+Police&title=So+Lonely');
  const media = await (await get()).json();
  assert.ok(media.coverUrl && media.previewUrl);
  const post = data => run('/itunes', { method:'POST', body:JSON.stringify({ artist:'The Police', title:'So Lonely', ...data }) });
  assert.equal((await post({coverUrl:'https://example.org/fake.jpg'})).status, 400);
  assert.equal((await post({coverUrl:'https://is1-ssl.mzstatic.com/fake.jpg'})).status, 200);
  assert.deepEqual(await (await get()).json(), media);
  assert.equal((await run('/itunes?artist=Unlisted&title=Unmatched')).status, 404);
  assert.equal(searches, 0);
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
  const duet = track('Counting Crows & BLØF', 'Holiday in Spain');
  assert.equal(selectTrack('BLØF & Counting Crows', 'Holiday in Spain', [duet]), duet);
  const feature = track('Eminem', 'Stan (feat. Dido)');
  assert.equal(selectTrack('Eminem ft. Dido', 'Stan', [feature]), feature);
  const first = { ...track('Jackson Browne', 'The Load-Out (Remastered)'), collectionId: 1, discNumber: 1, trackNumber: 9 };
  const second = { ...track('Jackson Browne', 'Stay (Remastered)'), collectionId: 1, discNumber: 1, trackNumber: 10 };
  assert.equal(selectTrack('Jackson Browne', 'The Load-Out/Stay', [first, second].values()), first);
  assert.equal(selectTrack('Jackson Browne', 'The Load-Out/Stay', [first, { ...second, collectionId: 2 }]), undefined);
  assert.equal(selectTrack('Jackson Browne', 'The Load-Out/Stay', [first, { ...second, discNumber: 2 }]), undefined);
});

test('chart history matches the recording and skips a retired media link', () => {
  const valid = 'https://npo-artistdb.b-cdn.net/images/old.jpg', dead = 'https://npo-artistdb.b-cdn.net/images/retired.jpg';
  const position = (artist, title, coverUrl) => ({ position: { current: 51 }, track: { id: 'song', artist, title, coverUrl, previewUrl: 'https://other.invalid/file.mp3' } });
  const find = chartRecordings([
    [2025, { positions: [position('Jeff Wayne', 'The Eve of the War (Albumversie)', dead)] }],
    [2024, { positions: [position('Jeff Wayne & Justin Hayward', 'The Eve of the War', valid)] }],
  ], new Set([dead]));
  const song = { artist: 'Jeff Wayne & Justin Hayward', title: 'The Eve of the War', rankings: { 2025: 51, 2024: 51 } };
  assert.equal(find(song).coverUrl, valid);
  assert.equal(find(song).previewUrl, null);
  assert.equal(find({ ...song, artist: 'Other Artist', title: 'Other Song' }), undefined);
});

test('the maintenance job publishes a new chart recording for subsequent offline visits', async t => {
  const song = { artist: 'Example Artist', title: 'Example Title', rankings: { 2025: 1 }, allTimeRank: 5001 };
  const art = 'https://npo-artistdb.b-cdn.net/images/fixture.jpg';
  const audio = 'https://assets.stemtool.npox.nl/audio/fixture.mp3';
  const position = { position: { current: 1 }, track: { id: 'fixture', artist: song.artist, title: song.title, coverUrl: art, previewUrl: audio } };
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    requests++;
    assert.match(String(url), /www\.nporadio2\.nl/);
    return Response.json({ chartDate: '2025-12-25', positions: Array(2000).fill(position) });
  });
  const job = await refreshMedia([song]);
  assert.ok(job.saved);
  assert.deepEqual(job.issues, []);
  const [entry] = await catalogWithMedia([song]);
  assert.equal(entry.mediaPage, 'updates');
  const updated = await (await run('/api/data/media?changes=1')).json();
  assert.deepEqual(updated[songKey(song.artist, song.title)], [art, audio]);
  assert.equal(requests, 1);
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
