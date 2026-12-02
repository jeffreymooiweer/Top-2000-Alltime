import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundledRows } from '../server/catalog.js';
import { buildArchive, sitemapGroups } from '../server/archive-index.js';
import { archiveResponse, legacyTarget } from '../server/archive.js';
import { handleRequest } from '../server/api.js';
import { escape, jsonScript } from '../server/archive-html.js';
import { siteOrigin, songPath, withArchivePaths } from '../utils/archivePaths.js';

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
    assert.doesNotMatch(upcoming,/pagina\/2"/);
  }
});

test('partial editions are never published as complete and the same URL switches to the complete chart', async () => {
  const incomplete = buildArchive(archive.rows.map(s => ({ ...s,rankings:{...s.rankings,2026:s.rankings['2025']===2000 ? null : s.rankings['2025']} })));
  assert.equal(incomplete.editions.has('2026'),false);
  const complete = buildArchive(archive.rows.map(s => ({ ...s,rankings:{...s.rankings,2026:s.rankings['2025']} })));
  assert.equal(complete.editions.get('2026').length,2000);
  const result = await archiveResponse('/top-2000/2026',new URLSearchParams(),complete);
  assert.match(await result.text(),/\/top-2000\/2026\/pagina\/2"/);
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
