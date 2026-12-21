import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../server/api.js';
import { buildArchive } from '../server/archive-index.js';
import { getCatalog, bundledRows } from '../server/catalog.js';
import { makeHomeTemplate, renderHome } from '../server/home.js';
import { validateEditions } from '../server/rankings.js';
import { writeCache } from '../server/cache.js';
import { appendAttempt } from '../server/maintenance.js';
import release from '../server/data/release.json' with { type: 'json' };

const read = path => handleRequest(new Request('https://test.example' + path));

test('the released backup, SEO chart and media report describe the same validated catalog', async () => {
  const songs = await bundledRows();
  const status = await (await read('/api/data/status?missing=1')).json();
  const { revision, ...validation } = release;
  assert.deepEqual(validateEditions(songs, { firstYear: 1999 }), validation);
  assert.equal(status.revision, revision);
  assert.deepEqual(status.validation, validation);
  assert.equal(status.media.all.cached, songs.length);
  assert.equal(status.media.beyond500.songs, songs.length - 500);
  assert.equal(status.media.all.both + status.media.missing.length, songs.length);
  const debuts = songs.filter(song => Object.values(song.rankings).filter(Boolean).length === 1 && song.rankings[validation.latest]);
  assert.equal(status.media.debuts.songs, debuts.length);
  assert.equal(status.media.debuts.both, debuts.length);
  const chart = await read('/allertijden');
  assert.match(chart.headers.get('Vercel-Cache-Tag'), /top2000-catalog/);
  assert.ok((await chart.text()).includes(songs[0].totalScore.toLocaleString('nl-NL')));
});

test('one built homepage can show two editions without reusing old scores or links', async () => {
  const shell = makeHomeTemplate('<head>asset.js</head><!--home:start-->old<!--hero:start--><h1>Hero</h1><!--hero:end-->old<!--home:end--><div id="root"></div><!--footer:start-->old<!--footer:end-->');
  const songs = await bundledRows();
  const live = buildArchive(songs);
  const prior = buildArchive(songs.filter(song => song.previousAllTimeRank).map(song => ({
    ...song, rankings: { ...song.rankings, [live.latest]: null },
    totalScore: song.totalScore - (song.rankings[live.latest] ? 2001 - song.rankings[live.latest] : 0),
    allTimeRank: song.previousAllTimeRank,
  })));
  const before = renderHome(shell, prior, () => null);
  const after = renderHome(shell, live, () => null);
  for (const [html, data] of [[before, prior], [after, live]]) {
    assert.ok(html.includes('tot en met ' + data.latest));
    assert.ok(html.includes(data.rows[0].totalScore.toLocaleString('nl-NL')));
    assert.ok(html.includes(data.rows.length.toLocaleString('nl-NL') + ' nummers'));
    assert.equal(html.match(/<h1>Hero<\/h1>/g).length, 1);
    assert.ok(html.includes('asset.js') && html.includes('id="root"'));
    assert.ok(!html.includes('<!--archive-home-->'));
  }
  assert.notEqual(before, after);
});

test('rejected Wikipedia editions leave the last valid ranking and its revision available', async t => {
  const existing = await getCatalog();
  const years = Array.from({ length: release.editions }, (_, i) => release.first + i);
  const header = ['Titel', 'Artiest', 'Jaar', ...years].map(v => '<th>' + v + '</th>').join('');
  const table = '<table><tr>' + header + '</tr>' + Array.from({ length: 2000 }, (_, i) =>
    '<tr><td>Track ' + i + '</td><td>Band</td><td>1990</td>' +
    '<td>' + (i + 1) + '</td>' + ('<td>' + (i + 1) + '</td>').repeat(years.length - 2) +
    '<td>' + (i === 1999 ? 1 : i + 1) + '</td></tr>').join('') + '</table>';
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(new URL(url).searchParams.get('prop'), 'text|revid');
    return Response.json({ parse: { text: { '*': table }, revid: release.revision + 1 } });
  });
  const reply = await handleRequest(new Request('https://test.example/api/data/all-time?force=true',
    { headers: { authorization: 'Bearer fixture' } }), { CRON_SECRET: 'fixture' });
  assert.equal(reply.status, 503);
  const status = await (await read('/api/data/status')).json();
  assert.equal(status.revision, existing.revision);
  assert.equal(status.lastAutomaticSuccess, null);
  assert.equal(status.attempts[0].error, 'invalid_positions');
  assert.equal(status.attempts[0].revision, release.revision + 1);
  assert.deepEqual(status.attempts[0].validation, { year: release.latest, unique: 1999, missing: 1, invalid: 0, duplicates: 1 });
  assert.equal((await getCatalog()).songs[0].totalScore, existing.songs[0].totalScore);
});

test('a later failure or manual refresh does not erase the last automatic success', () => {
  const automatic = { trigger: 'cron', catalogSaved: true, revision: 1 };
  let history = appendAttempt(null, automatic);
  const manual = { trigger: 'manual', catalogSaved: true, revision: 2 };
  history = appendAttempt(history, manual);
  history = appendAttempt(history, { trigger: 'cron', catalogSaved: false });
  assert.deepEqual(history.lastAutomaticSuccess, automatic);
  assert.deepEqual(history.lastSuccess, manual);
  assert.equal(history.attempts.length, 3);
});

test('RSS timeouts, an incomplete document and an empty feed cannot replace the last usable articles', async t => {
  const valid = '<rss><channel><item><title>Top 2000 news</title><link>https://www.nporadio2.nl/news</link></item></channel></rss>';
  const cases = [valid, valid.slice(0, -6), '<rss><channel></channel></rss>', null];
  t.mock.method(globalThis, 'fetch', async () => {
    const next = cases.shift();
    if (next === null) throw new Error('Offline');
    return new Response(next);
  });
  const first = await read('/api/news');
  assert.equal(first.headers.get('X-Cache'), 'MISS');
  const data = await first.json();
  assert.equal(data.length, 1);
  assert.equal((await read('/api/news')).headers.get('X-Cache'), 'HIT');
  for (let i = 0; i < 3; i++) {
    await writeCache('news_feed_json', [], 10);
    const cached = await read('/api/news');
    assert.equal(cached.headers.get('X-Cache'), 'STALE');
    assert.match(cached.headers.get('Vercel-CDN-Cache-Control'), /s-maxage=60,/);
    assert.deepEqual(await cached.json(), data);
  }
});
