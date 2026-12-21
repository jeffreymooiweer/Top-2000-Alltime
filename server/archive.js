import { announcedEdition, comparisonPath, siteOrigin, songPath, yearPath } from '../utils/archivePaths.js';
import { songKey } from '../utils/itunesMatch.js';
import { cachedMedia, cachedRow } from './media-index.js';
import { currentArchive, hasEditionComparison, sitemapGroups } from './archive-index.js';
import { compareFirstEdition, comparisonCsv, comparisonDownload, comparisonPage } from './archive-comparison.js';
import { escape, layout, link, musicCards } from './archive-html.js';
import { artistDirectory, artistPage, methodology, ranking, records, songPage, yearOverview } from './archive-pages.js';

import { publishedHome } from './home.js';
import { publishedEdition } from './published-edition.js';

export function isArchivePath(path) {
  return /^\/(?:allertijden|jaarlijsten|top-2000|artiesten|artiest|nummer|statistieken|over-de-lijst|zoeken|sitemaps|sitemap\.xml)(?:\/|$)/.test(path);
}

export function legacyTarget(params) {
  if (params.has('weergave') || params.has('q') || params.has('error') || params.has('code')) return false;
  return params.has('song') !== params.has('year');
}

function response(body, type, status = 200, noindex = false) {
  const headers = { 'Content-Type':type+'; charset=utf-8', 'Cache-Control':'public, max-age=60' };
  if (noindex || status !== 200) headers['X-Robots-Tag'] = 'noindex, follow';
  if (!noindex && status === 200) {
    headers['Vercel-CDN-Cache-Control'] = 'public, s-maxage=3600, stale-while-revalidate=300';
    headers['Vercel-Cache-Tag'] = 'top2000-catalog';
  }
  else headers['Cache-Control'] = 'private, no-store';
  return new Response(body,{status,headers});
}

function redirect(path) { return new Response(null,{status:308,headers:{ Location:siteOrigin+path, 'Cache-Control':'public, max-age=300' }}); }

const groupNames = ['overzichten','jaarlijsten','artiesten','nummers'];
const xml = (tag, children) => `<?xml version="1.0" encoding="UTF-8"?><${tag} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${children}</${tag}>`;
function sitemap(path, index) {
  if (path === '/sitemap.xml') return xml('sitemapindex',groupNames.map(name=>`<sitemap><loc>${siteOrigin}/sitemaps/${name}.xml</loc></sitemap>`).join(''));
  const name = path.match(/^\/sitemaps\/([a-z]+)\.xml$/)?.[1];
  if (groupNames.includes(name)) return xml('urlset',sitemapGroups(index)[name].map(url=>`<url><loc>${escape(siteOrigin+url)}</loc></url>`).join(''));
}

function search(index, query, mediaFor) {
  const term = query.trim().slice(0,160);
  const words = term.toLocaleLowerCase('nl').split(/\s+/).filter(Boolean);
  const results = words.length ? index.rows.filter(s => words.every(word=>(s.artist+' '+s.title).toLocaleLowerCase('nl').includes(word))) : [];
  return { heading:'Zoeken in de Top 2000', description:'Zoek op nummer of artiest in alle edities.', body:
    `<form class="archive-search" action="/zoeken" role="search"><label for="term">Artiest of nummer</label><div><input id="term" name="q" type="search" value="${escape(term)}" maxlength="160" required><button>Zoeken</button></div></form>`+
    (term ? `<p>${results.length} ${results.length===1?'resultaat':'resultaten'} voor <strong>${escape(term)}</strong>.</p>` : '')+
    (results.length ? musicCards(results.slice(0,100),null,mediaFor) : '')+
    (results.length>100?'<p>De eerste 100 resultaten staan hierboven. Vul een specifiekere zoekterm in om de selectie te verkleinen.</p>':'') };
}

let mediaPromise, mediaExpiry = 0;
async function mediaLookup() {
  if (!mediaPromise || Date.now()>mediaExpiry) {
    mediaExpiry = Date.now()+60000;
    mediaPromise = cachedMedia().catch(() => { mediaPromise = undefined; return null; });
  }
  const media = await mediaPromise;
  return song => media ? cachedRow(media,songKey(song.artist,song.title)) : null;
}

export async function archiveResponse(path, params, index, loadMedia) {
  if (path !== '/' && path.endsWith('/')) return redirect(path.replace(/\/+$/,''));
  index ??= await currentArchive();
  if (path === '/legacy' || path === '/') {
    const song = index.ids.get(params.get('song')), year = params.get('year');
    if (song) return redirect(songPath(song));
    if (year === 'all-time') return redirect('/allertijden');
    if (index.editions.has(year) || year===String(index.featured)) return redirect(yearPath(year));
  }
  const xmlBody = sitemap(path,index);
  if (xmlBody) return response(xmlBody,'application/xml');
  let page;
  const getMedia = async () => loadMedia || await mediaLookup();
  if (path === '/home' || (path === '/' && !legacyTarget(params))) {
    const privateView = ['q', 'weergave', 'code', 'error', 'song', 'year'].some(key => params.has(key));
    return response(await publishedHome(index, await getMedia()), 'text/html', 200, privateView);
  }
  const rankingPath = path.match(/^\/(allertijden|top-2000\/(\d{4}))(?:\/pagina\/([1-9]\d*))?$/);
  if (rankingPath) {
    const [,base,year,number] = rankingPath;
    if (number === '1' && (!year || index.editions.has(year) || year===String(index.featured))) return redirect('/'+base);
    if (year===String(announcedEdition) && !index.editions.has(year)) {
      page = await publishedEdition(index, Number(number || 1), params.get('q') || '');
    }
    else page = ranking(index,year,Number(number || 1),await getMedia());
  } else if ((path === comparisonPath || path === comparisonDownload) && hasEditionComparison(index)) {
    const comparison = compareFirstEdition(index);
    if (path === comparisonDownload) {
      const file = response(comparisonCsv(comparison), 'text/csv');
      file.headers.set('Content-Disposition', `attachment; filename="top-2000-1999-${comparison.latest}.csv"`);
      file.headers.set('X-Robots-Tag', 'noindex, follow');
      return file;
    }
    page = comparisonPage(comparison);
  } else if (path==='/jaarlijsten') page=yearOverview(index,await getMedia());
  else if (path==='/artiesten' || /^\/artiesten\/(?:[a-z]|0-9)$/.test(path)) page=artistDirectory(index,path.split('/')[2]);
  else if (index.artists.has(path)) page=artistPage(index,index.artists.get(path),await getMedia());
  else if (index.recordings.has(path)) {
    const song=index.recordings.get(path);
    page=songPage(index,song,await (await getMedia())(song));
  } else if (path==='/statistieken') page=records(index);
  else if (path==='/over-de-lijst') page=methodology(index);
  else if (path==='/zoeken') page=search(index,params.get('q') || '',await getMedia());
  if (!page) {
    const missing = { status:404, heading:'Pagina niet gevonden', body:`<p>Deze pagina staat niet in het archief. ${link('/jaarlijsten','Bekijk alle jaarlijsten')} of ${link('/zoeken','zoek op artiest en nummer')}.</p>` };
    return response(layout(index,path,missing),'text/html',404);
  }
  return response(layout(index,path,page),'text/html',200,path==='/zoeken' || Boolean(rankingPath && (params.has('q') || params.has('song'))));
}
