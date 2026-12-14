import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coverThumbnail } from '../utils/imageSizes.js';
import { artistPath, comparisonPath, firstEdition, firstEditionGraphic, homeDescription, homeTitle, pagePath, siteOrigin, songPath, yearPath } from '../utils/archivePaths.js';
import { hasEditionComparison, pageSize } from './archive-index.js';

export const archiveStyles = readFileSync(join(process.cwd(), 'public/archief.css'), 'utf8');
export const bannerDecoration = readFileSync(join(process.cwd(), 'public/Image/radio-header.svg'), 'utf8');

export const format = value => value.toLocaleString('nl-NL');
export const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
export const link = (path, label) => `<a href="${escape(path)}">${escape(label)}</a>`;
export const songLink = song => link(songPath(song), song.title);
export const yearLink = year => link(yearPath(year), 'Top 2000 ' + year);
export const official = 'https://www.nporadio2.nl/top2000';
export const wiki = "https://nl.wikipedia.org/wiki/Lijst_van_Radio_2-Top_2000%27s";

const menuIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M3 5.5h18M3 12h18M3 18.5h18"/></svg>';
const searchIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/></svg>';

export function header(featured, current = '/') {
  const destinations = [
    ['/', 'Home'], [yearPath(featured), 'Top 2000 ' + featured], ['/jaarlijsten', 'Jaarlijsten'],
    ['/allertijden', 'Lijst aller tijden'], ['/artiesten', 'Artiesten'], ['/statistieken', 'Statistieken en records'],
    ['/#nieuws', 'Nieuws'], ['/over-de-lijst', 'Hoe werkt het?'],
  ];
  const links = destinations.map(([path, label]) => {
    const active = path === current ? ' aria-current="page"' : '';
    return `<a href="${path}"${active}>${escape(label)}</a>`;
  }).join('');
  return `<header class="site-head"><div class="site-head-inner">
    <button id="site-menu" class="site-tool" popovertarget="site-drawer" aria-label="Menu openen">${menuIcon}</button>
    <a id="site-home" class="site-logo" href="/" aria-label="Top 2000 Allertijden, home"><img src="/Image/top2000-header.webp" alt="Top 2000" width="128" height="64"></a>
    <a id="site-search" class="site-tool" href="/zoeken" aria-label="Zoeken">${searchIcon}</a>
  </div></header>
  <nav id="site-drawer" class="site-drawer" popover aria-label="Hoofdnavigatie" onclick="if(event.target.closest('a'))this.hidePopover?.()">
    <div class="drawer-head"><img src="/Image/top2000-header.webp" width="128" height="64" alt="Top 2000"><button class="site-tool" popovertarget="site-drawer" popovertargetaction="hide" aria-label="Menu sluiten">&#215;</button></div>
    <div class="drawer-links">${links}</div>
    <div class="drawer-foot">${link('https://mooiweer.me', 'Jeffrey Mooiweer')} · ${link('https://github.com/jeffreymooiweer/Top-2000-Alltime','GitHub')} · ${link('https://vercel.com/','Vercel')}</div>
  </nav>`;
}

export function footer(index) {
  const comparison = hasEditionComparison(index) ? link(comparisonPath, 'De Top 2000 van 1999, toen en nu') : '';
  return `<footer class="archive-foot"><div><a class="foot-brand" href="/"><img src="/Image/top2000-header.webp" alt="Top 2000 Allertijden" width="128" height="64" loading="lazy"></a><nav aria-label="Meer over de Top 2000">${link('/jaarlijsten','Jaarlijsten')}${link('/allertijden','Lijst aller tijden')}${link('/artiesten','Artiesten')}${link('/statistieken','Statistieken en records')}${comparison}${link('/over-de-lijst','Bronnen en puntentelling')}</nav><p>Onafhankelijk Top 2000-archief van Jeffrey Mooiweer. ${link(official,'NPO Radio 2')}</p></div></footer>`;
}

export function jsonScript(object) {
  return `<script type="application/ld+json">${JSON.stringify(object).replace(/</g, '\\u003c')}</script>`;
}

export function meta(path, title, description) {
  const url = escape(siteOrigin + path);
  const firstEditionCard = path === yearPath(firstEdition) || path === comparisonPath;
  const image = siteOrigin + (firstEditionCard ? firstEditionGraphic : '/Image/top2000.png');
  const alt = firstEditionCard ? 'De top drie van 1999 met Bohemian Rhapsody, Hotel California en Child in Time.' : 'Top 2000 Allertijden';
  const dimensions = firstEditionCard ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : '';
  return `<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:locale" content="nl_NL"><meta property="og:site_name" content="Top 2000 Allertijden"><meta property="og:url" content="${url}"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:image" content="${image}">
<meta property="og:image:alt" content="${alt}">${dimensions}
<meta name="twitter:card" content="${firstEditionCard ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${escape(title)}"><meta name="twitter:description" content="${escape(description)}"><meta name="twitter:image" content="${image}"><meta name="twitter:image:alt" content="${alt}">`;
}

export function layout(index, path, { title, heading, description, intro = '', body = '', crumbs = [], entity, status = 200, chart, artwork = '' }) {
  const trail = [['/', 'Home'], ...crumbs, [path, heading]];
  const breadcrumbs = trail.map(([url, name], i) => i === trail.length - 1 ? `<span aria-current="page">${escape(name)}</span>` : link(url, name));
  const graph = [{ '@type':'BreadcrumbList', itemListElement:trail.map(([url, name],i) => ({ '@type':'ListItem', position:i+1, name, item:siteOrigin+url })) }];
  if (entity) graph.push(entity);
  const titleText = title || heading + ' | Top 2000 Allertijden';
  const head = status === 200 ? meta(path, titleText, description) + jsonScript({ '@context':'https://schema.org', '@graph':graph }) : `<title>${escape(titleText)}</title><meta name="robots" content="noindex">`;
  const chartAssets = chart ? '<link id="chart-styles" rel="stylesheet" href="/chart-ui.css" media="print"><script type="module" src="/chart-entry.js"></script>' : '';
  const player = chart ? `<section id="initial-chart" class="chart-shell chart-fallback">
    <div class="fallback-filters"><h2>De ranglijst</h2><a class="fallback-year" href="/jaarlijsten">Jaar <strong>${chart.year === 'all-time' ? 'Allertijden' : escape(chart.year)}</strong><span aria-hidden="true">⌄</span></a>
      <form class="archive-search" action="/zoeken" role="search"><label for="fallback-search">Zoek een artiest of nummer</label><div><input id="fallback-search" name="q" type="search" placeholder="Zoeken" required><button>Zoeken</button></div></form></div>
    <div class="fallback-results"><p>${escape(chart.range)}</p>${chart.pager}${chart.cards}${chart.pager}</div></section><div id="root" data-chart-year="${escape(chart.year)}" data-chart-start="${chart.start}" data-chart-count="${chart.count}"></div>` : '';
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#e60028">${head}<link rel="icon" sizes="192x192" href="/Image/top2000-icon-192.png"><link rel="preload" href="/fonts/oswald-latin-v57.woff2" as="font" type="font/woff2" crossorigin>${chartAssets}<style>${archiveStyles}</style></head><body class="archive-page"><a class="skip" href="#inhoud">Naar de inhoud</a>${header(index.featured,path)}<main id="inhoud" class="archive-stage"><header class="archive-banner${artwork ? ' record-banner' : ''}"><div class="archive-decoration" aria-hidden="true">${bannerDecoration}</div><nav class="crumbs" aria-label="Kruimelpad">${breadcrumbs.join('<span aria-hidden="true">/</span>')}</nav>${artwork}<h1>${escape(heading)}</h1>${intro ? '<p class="archive-intro">'+intro+'</p>' : ''}</header><div class="archive-copy${chart ? ' chart-context' : ''}">${body}</div>${player}</main>${footer(index)}</body></html>`;
}

export function table(headings, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headings.map(label => `<th scope="col">${escape(label)}</th>`).join('')}</tr></thead><tbody>${rows.map(cells => `<tr>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function coverImage(song, media, size = 160) {
  const original = media?.[1];
  if (!original) return '<span class="cover-disc" aria-hidden="true"></span>';
  const thumbnail = coverThumbnail(original, size);
  const fallback = thumbnail === original ? '' : ` data-original="${escape(original)}" onerror="this.onerror=null;this.src=this.dataset.original"`;
  return `<img src="${escape(thumbnail)}"${fallback} width="${size}" height="${size}" loading="lazy" fetchpriority="low" decoding="async" alt="">`;
}

export function musicCards(songs, year, mediaFor = () => null) {
  const rows = songs.map(song => {
    const rank = year ? song.rankings[year] : song.allTimeRank;
    const previous = year ? song.rankings[Number(year)-1] : song.previousAllTimeRank;
    const change = previous ? previous-rank : null;
    const tone = change == null || !change ? 'even' : change > 0 ? 'up' : 'down';
    const label = change == null ? 'Nieuw' : change > 0 ? '+'+change : change < 0 ? String(change) : '–';
    return `<li class="track-row" id="positie-${rank}"><div class="track-number"><span>${format(rank)}</span><small class="${tone}">${escape(label)}</small></div>
      <a class="track-art" href="${escape(songPath(song))}" aria-label="${escape(song.title)}">${coverImage(song, mediaFor(song))}</a>
      <div class="track-label"><a class="track-artist" href="${escape(artistPath(song.artist))}">${escape(song.artist)}</a><a class="track-title" href="${escape(songPath(song))}">${escape(song.title)}</a><small>Score: ${format(song.totalScore)}</small></div>
      <a class="track-chart" href="${escape(songPath(song))}" aria-label="Noteringen van ${escape(song.title)}"><img src="/Image/chart.png" alt="" width="24" height="24" loading="lazy"></a></li>`;
  });
  return '<ol class="track-list">' + rows.join('') + '</ol>';
}

export function pager(base, current, total, suffix = '') {
  const count = Math.ceil(total / pageSize);
  if (count < 2) return '';
  const numbered = Array.from({ length:count }, (_, i) => i+1).filter(p => p === 1 || p === count || Math.abs(current - p) <= 2);
  const parts = [];
  if (current > 1) parts.push(link(pagePath(base,current-1) + suffix,'Vorige'));
  numbered.forEach((p, i) => {
    if (i && p > numbered[i-1]+1) parts.push('<span aria-hidden="true">…</span>');
    parts.push(p === current ? `<strong aria-current="page">${p}</strong>` : link(pagePath(base,p) + suffix,String(p)));
  });
  if (current < count) parts.push(link(pagePath(base,current+1) + suffix,'Volgende'));
  return `<nav class="pager" aria-label="Pagina’s">${parts.join(' ')}</nav>`;
}

export function homeSnapshot(index, hero, mediaFor) {
  const first = index.years.at(-1), last = index.latest;
  return `${header(index.featured)}<div class="max-w-6xl mx-auto md:px-4 w-full font-sans">${hero}</div><div id="initial-chart"><main class="archive-stage"><section id="ranglijst" class="chart-shell"><h2>De tien hoogste nummers aller tijden</h2><p>Vergelijk ${format(index.rows.length)} nummers uit ${index.years.length} edities, van ${first} tot en met ${last}.</p>
    <form class="archive-search" action="/zoeken" role="search"><label for="archive-search">Zoek een artiest of nummer</label><div><input id="archive-search" type="search" name="q" required><button>Zoeken</button></div></form>
    ${musicCards(index.rows.slice(0,10), null, mediaFor)}<p>${link('/allertijden','Bekijk de volledige ranglijst aller tijden')}</p></section><div class="archive-copy"><h2>Top 2000 per jaar</h2><p class="links">${[...new Set([String(index.featured), ...index.years])].map(yearLink).join(' ')}</p></div></main></div>`;
}

export function homepageHead() {
  return meta('/',homeTitle,homeDescription) + jsonScript({ '@context':'https://schema.org', '@type':'WebSite', name:'Top 2000 Allertijden', alternateName:'Top2000 Allertijden', url:siteOrigin+'/', inLanguage:'nl', description:homeDescription, author:{ '@type':'Person', name:'Jeffrey Mooiweer' } });
}
