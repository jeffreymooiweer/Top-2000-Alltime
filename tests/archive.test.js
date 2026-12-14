import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundledRows } from '../server/catalog.js';
import { buildArchive, sitemapGroups } from '../server/archive-index.js';
import { compareFirstEdition, comparisonCsv, comparisonDownload } from '../server/archive-comparison.js';
import { archiveResponse, legacyTarget } from '../server/archive.js';
import { handleRequest } from '../server/api.js';
import { escape, jsonScript } from '../server/archive-html.js';
import { chartShareUrl, comparisonPath, firstEditionGraphic, siteOrigin, songPath, withArchivePaths } from '../utils/archivePaths.js';

const archive = buildArchive(await bundledRows());
const fetchPage = (path, params = '') => archiveResponse(path,new URLSearchParams(params),archive,() => null);

test('every ranked recording, artist and complete edition has a unique canonical URL in the sitemap', async () => {
  const groups = sitemapGroups(archive), paths = Object.values(groups).flat();
  assert.equal(new Set(paths).size, paths.length);
  assert.equal(groups.nummers.length,archive.rows.length);
  assert.equal(groups.artiesten.length,archive.artists.size);
  assert.equal(archive.editions.get('1999').length,2000);
  for (const [year, chart] of archive.editions) {
    chart.forEach((s,i) => assert.equal(s.rankings[year],i+1));
    assert.ok(groups.jaarlijsten.includes('/top-2000/'+year+'/pagina/20'));
  }
  for (const [name, group] of Object.entries(groups)) {
    const response = await fetchPage('/sitemaps/'+name+'.xml');
    const xml = await response.text();
    assert.match(response.headers.get('Content-Type'),/^application\/xml/);
    assert.equal((xml.match(/<loc>/g) || []).length,group.length);
  }
  assert.ok(!paths.some(path => path.includes('?')));
});

test('direct links give real chart data, canonicals, breadcrumbs and navigation without JavaScript', async () => {
  const pages = ['/jaarlijsten','/statistieken','/top-2000/2025/pagina/20','/artiesten/q','/artiest/queen','/nummer/queen/bohemian-rhapsody'];
  for (const path of pages) {
    const response = await fetchPage(path), html = await response.text();
    assert.equal(response.status,200);
    assert.ok(html.includes('rel="canonical" href="'+siteOrigin+path+'"'));
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.ok(schema['@graph'].some(item=>item['@type']==='BreadcrumbList'));
    assert.equal((html.match(/<h1>/g) || []).length,1);
    assert.match(html,/<a href="\/jaarlijsten">/);
  }
  const last = await (await fetchPage('/top-2000/2025/pagina/20')).text();
  assert.ok(last.includes(songPath(archive.editions.get('2025').at(-1))));
  const edition = await (await fetchPage('/top-2000/2025')).text();
  assert.match(edition,/Stijgers, dalers en binnenkomers in 2025/);
  assert.match(edition,/Hoogste binnenkomer \(debuut\)|Hoogste binnenkomer \(terugkeer\)/);
  assert.match(edition, /id="root" data-chart-year="2025" data-chart-start="1" data-chart-count="100"/);
  assert.ok(edition.includes('<style>@font-face'));
  assert.ok(edition.includes('class="archive-decoration" aria-hidden="true"><svg'));
  assert.ok(edition.includes('href="/chart-ui.css" media="print"'));
  assert.match(edition, /src="\/chart-entry\.js"/);
  assert.equal((edition.match(/class="track-row"/g) || []).length, 100);
  assert.match(last, /id="root" data-chart-year="2025" data-chart-start="1901" data-chart-count="100"/);
  assert.match(last, /id="positie-2000"/);
  const overall = await (await fetchPage('/allertijden')).text();
  assert.match(overall, /data-chart-year="all-time"/);
  assert.match(overall, /popovertarget="site-drawer"/);
  assert.match((await fetchPage('/top-2000/2025','q=Queen')).headers.get('X-Robots-Tag'), /noindex/);
  const upcoming = await (await fetchPage('/top-2000/2026')).text();
  if (!archive.editions.has('2026')) {
    assert.match(upcoming,/14 december/);
    assert.match(upcoming, /pagina\/2"/);
    const lastPage = await (await fetchPage('/top-2000/2026/pagina/20')).text();
    assert.match(lastPage, /<td>2\.000<\/td><td>Touch Me<\/td><td>The Doors<\/td>/);
    assert.equal((await fetchPage('/top-2000/2026/pagina/21')).status, 404);
    const filtered = await fetchPage('/top-2000/2026', 'q=Jolene');
    assert.match(filtered.headers.get('X-Robots-Tag'), /noindex/);
    assert.match(await filtered.text(), /<td>10<\/td><td>Jolene<\/td><td>Dolly Parton<\/td>/);
  }
});

test('partial editions are never published as complete and the same URL switches to the complete chart', async () => {
  const incomplete = buildArchive(archive.rows.map(s => ({ ...s,rankings:{...s.rankings,2026:s.rankings['2025']===2000 ? null : s.rankings['2025']} })));
  assert.equal(incomplete.editions.has('2026'),false);
  assert.equal(compareFirstEdition(incomplete).latest, archive.latest);
  const complete = buildArchive(archive.rows.map(s => ({ ...s,rankings:{...s.rankings,2026:s.rankings['2025']} })));
  assert.equal(complete.editions.get('2026').length,2000);
  assert.equal(compareFirstEdition(complete).latest, '2026');
  const result = await archiveResponse('/top-2000/2026',new URLSearchParams(),complete);
  assert.match(await result.text(),/\/top-2000\/2026\/pagina\/2"/);
});

test('the first edition and its shareable comparison use complete charts and distinct canonical URLs', async () => {
  const first = await (await fetchPage('/top-2000/1999')).text();
  const inner = await (await fetchPage('/top-2000/1999/pagina/6')).text();
  assert.match(first, /<title>Top 2000 van 1999 – de eerste lijst met alle 2.000 nummers<\/title>/);
  assert.ok(inner.includes('href="/top-2000/1999">Bekijk de Top 2000 van 1999 vanaf nummer 1'));
  assert.ok(first.includes('href="' + comparisonPath + '"'));
  assert.ok(sitemapGroups(archive).overzichten.includes(comparisonPath));
  assert.ok(!Object.values(sitemapGroups(archive)).flat().includes(comparisonDownload));
  const html = await (await fetchPage(comparisonPath)).text();
  assert.ok(html.includes('rel="canonical" href="' + siteOrigin + comparisonPath + '"'));
  assert.ok(html.includes('href="' + comparisonDownload + '"'));
  for (const page of [first, html]) {
    assert.ok(page.includes('property="og:image" content="' + siteOrigin + firstEditionGraphic + '"'));
    assert.match(page, /name="twitter:card" content="summary_large_image"/);
  }
  assert.ok(html.includes('href="' + firstEditionGraphic + '" download'));
  assert.match(inner, /name="twitter:card" content="summary"/);

  const { rows, editionCount } = compareFirstEdition(archive);
  const firstChart = archive.editions.get('1999');
  const latestChart = new Set(archive.editions.get(archive.latest));
  const presentEachYear = new Set(firstChart);
  for (const chart of archive.editions.values()) {
    const listed = new Set(chart);
    for (const song of presentEachYear) if (!listed.has(song)) presentEachYear.delete(song);
  }
  assert.equal(rows.length, 2000);
  assert.equal(rows.filter(row => row.appearances === editionCount).length, presentEachYear.size);
  assert.equal(rows.filter(row => row.latestRank !== null).length, firstChart.filter(song => latestChart.has(song)).length);
  const file = await fetchPage(comparisonDownload);
  assert.match(file.headers.get('Content-Type'), /^text\/csv/);
  assert.match(file.headers.get('X-Robots-Tag'), /noindex/);
  assert.match(file.headers.get('Vercel-CDN-Cache-Control'), /s-maxage=/);
  assert.equal((await file.text()).trimEnd().split('\r\n').length, 2001);

  const missingFirst = buildArchive([{ ...firstChart[0], rankings: {} }]);
  assert.ok(!sitemapGroups(missingFirst).overzichten.includes(comparisonPath));
  for (const path of [comparisonPath, comparisonDownload]) {
    assert.equal((await archiveResponse(path, new URLSearchParams(), missingFirst)).status, 404);
  }
});

test('spreadsheet exports escape cell contents and chart shares carry only public chart state', () => {
  const rows = [{ song: { artist: '=Name', title: 'A; "B"' }, firstRank: 1, latestRank: null, appearances: 1 }];
  assert.ok(comparisonCsv({ rows, latest: '2025' }).includes(`"1";"'=Name";"A; ""B""";"";"1"`));
  const selection = { chartPath: '/top-2000/1999/pagina/6', year: '1999', song: null, query: 'A & B', hash: '#positie-501' };
  assert.equal(chartShareUrl(selection), siteOrigin + '/top-2000/1999/pagina/6?q=A+%26+B#positie-501');
  assert.equal(chartShareUrl({ ...selection, chartPath: '', query: '', hash: '#access_token=example' }), siteOrigin + '/top-2000/1999');
  assert.equal(chartShareUrl({ ...selection, song: archive.rows[0] }), siteOrigin + songPath(archive.rows[0]));
});

test('bookmarks redirect, invalid pages return 404, searches and service URLs stay outside the index', async () => {
  const song = archive.rows[0];
  const old = await fetchPage('/legacy',new URLSearchParams({song:song.id}));
  assert.equal(old.status,308);
  assert.equal(old.headers.get('Location'),siteOrigin+songPath(song));
  for (const path of ['/nummer/does/not-exist','/allertijden/pagina/500','/top-2000/2125','/artiesten/xyz','/top-2000/2025/pagina/0']) {
    assert.equal((await fetchPage(path)).status,404);
  }
  assert.equal((await fetchPage('/top-2000/2025/pagina/1')).headers.get('Location'),siteOrigin+'/top-2000/2025');
  for (const query of ['song=x&year=2025','song=x&q=y','year=2025&weergave=interactief','code=abc&year=2022']) assert.equal(legacyTarget(new URLSearchParams(query)),false);
  const search = await fetchPage('/zoeken','q=%3Cscript%3E');
  assert.match(search.headers.get('X-Robots-Tag'),/noindex/);
  assert.ok((await search.text()).includes('&lt;script&gt;'));
  const api = await handleRequest(new Request(siteOrigin+'/api/data/all-time'));
  assert.match(api.headers.get('X-Robots-Tag'),/noindex/);
});

test('special characters are escaped and colliding song names keep distinct links', () => {
  assert.equal(escape('<a>"&'), '&lt;a&gt;&quot;&amp;');
  assert.ok(!jsonScript({name:'</script><img>'}).includes('</script><img>'));
  const tracks = [{id:'a',artist:'Singer',title:'Één!'},{id:'b',artist:'Singer',title:'Een'}];
  assert.equal(new Set(withArchivePaths(tracks).map(songPath)).size,2);
});
