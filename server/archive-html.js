import { artistPath, homeDescription, homeTitle, pagePath, siteOrigin, songPath, yearPath } from '../utils/archivePaths.js';
import { pageSize } from './archive-index.js';

export const format = value => value.toLocaleString('nl-NL');
export const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
export const link = (path, label) => `<a href="${escape(path)}">${escape(label)}</a>`;
export const songLink = song => link(songPath(song), song.title);
export const yearLink = year => link(yearPath(year), 'Top 2000 ' + year);
export const official = 'https://www.nporadio2.nl/top2000';
export const wiki = "https://nl.wikipedia.org/wiki/Lijst_van_Radio_2-Top_2000%27s";

export function navigation(featured) {
  return `<nav class="archive-nav" aria-label="Top 2000 archief">${yearLink(featured)}${link('/jaarlijsten','Jaarlijsten')}${link('/allertijden','Allertijden')}${link('/artiesten','Artiesten')}${link('/statistieken','Records')}${link('/zoeken','Zoeken')}</nav>`;
}

export function header(featured) {
  return `<a class="skip" href="#inhoud">Naar de inhoud</a><header class="mast"><div>${link('/', 'Top 2000 Allertijden')}${navigation(featured)}</div></header>`;
}

export function footer() {
  return `<footer class="archive-foot">Onafhankelijk Top 2000-archief van Jeffrey Mooiweer. ${link('/over-de-lijst','Bronnen en puntentelling')} · ${link(official,'NPO Radio 2')}</footer>`;
}

export function jsonScript(object) {
  return `<script type="application/ld+json">${JSON.stringify(object).replace(/</g, '\\u003c')}</script>`;
}

export function meta(path, title, description) {
  const url = escape(siteOrigin + path), image = siteOrigin + '/Image/top2000.png';
  return `<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:locale" content="nl_NL"><meta property="og:site_name" content="Top 2000 Allertijden"><meta property="og:url" content="${url}"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escape(title)}"><meta name="twitter:description" content="${escape(description)}"><meta name="twitter:image" content="${image}">`;
}

export function layout(index, path, { title, heading, description, body, crumbs = [], entity, status = 200 }) {
  const trail = [['/', 'Home'], ...crumbs, [path, heading]];
  const breadcrumbs = trail.map(([url, name], i) => i === trail.length - 1 ? `<span aria-current="page">${escape(name)}</span>` : link(url, name));
  const graph = [{ '@type':'BreadcrumbList', itemListElement:trail.map(([url, name],i) => ({ '@type':'ListItem', position:i+1, name, item:siteOrigin+url })) }];
  if (entity) graph.push(entity);
  const titleText = title || heading + ' | Top 2000 Allertijden';
  const head = status === 200 ? meta(path, titleText, description) + jsonScript({ '@context':'https://schema.org', '@graph':graph }) : `<title>${escape(titleText)}</title><meta name="robots" content="noindex">`;
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#c90024">${head}<link rel="icon" sizes="192x192" href="/Image/top2000-icon-192.png"><link rel="stylesheet" href="/archief.css"></head><body class="archive">${header(index.featured)}<main id="inhoud" class="archive-main"><nav class="crumbs" aria-label="Kruimelpad">${breadcrumbs.join(' <span aria-hidden="true">/</span> ')}</nav><h1>${escape(heading)}</h1>${body}</main>${footer()}</body></html>`;
}

export function table(headings, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headings.map(label => `<th scope="col">${escape(label)}</th>`).join('')}</tr></thead><tbody>${rows.map(cells => `<tr>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function musicTable(songs, year) {
  return table(['Positie', 'Nummer', 'Artiest', year ? 'Allertijden' : 'Punten'], songs.map(song => [year ? song.rankings[year] : song.allTimeRank, songLink(song), link(artistPath(song.artist),song.artist), year ? song.allTimeRank : format(song.totalScore)]));
}

export function pager(base, current, total) {
  const count = Math.ceil(total / pageSize);
  if (count < 2) return '';
  const numbered = Array.from({ length:count }, (_, i) => i+1).filter(p => p === 1 || p === count || Math.abs(current - p) <= 2);
  const parts = [];
  if (current > 1) parts.push(link(pagePath(base,current-1),'Vorige'));
  numbered.forEach((p, i) => {
    if (i && p > numbered[i-1]+1) parts.push('<span aria-hidden="true">…</span>');
    parts.push(p === current ? `<strong aria-current="page">${p}</strong>` : link(pagePath(base,p),String(p)));
  });
  if (current < count) parts.push(link(pagePath(base,current+1),'Volgende'));
  return `<nav class="pager" aria-label="Pagina’s">${parts.join(' ')}</nav>`;
}

export function homeSnapshot(index, hero) {
  const first = index.years.at(-1), last = index.latest;
  return `<header class="bg-[#e60028] text-white shadow-lg sticky top-0 z-50"><div class="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between"><div class="flex items-center gap-4"><a id="site-menu" href="/jaarlijsten" class="p-2" aria-label="Alle jaarlijsten"><svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/></svg></a><a id="site-home" href="/"><img src="/Image/top2000-header.webp" alt="Top 2000" width="128" height="64" class="h-16 w-auto object-contain py-1"></a></div><a id="site-search" href="/zoeken" class="p-2" aria-label="Zoeken"><svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg></a></div></header>
<div class="max-w-6xl mx-auto md:px-4 w-full font-sans">${hero}</div><div id="initial-chart"><main class="max-w-6xl mx-auto md:px-4 w-full"><div class="archive"><div class="archive-main" id="ranglijst"><h2>De tien hoogste nummers aller tijden</h2><p class="lead">Vergelijk ${format(index.rows.length)} nummers uit de ${index.years.length} jaarlijsten van NPO Radio 2, van ${first} tot en met ${last}.</p><form action="/zoeken" role="search"><label for="archive-search">Zoek een artiest of nummer</label><div class="search-row"><input id="archive-search" type="search" name="q" required><button>Zoeken</button></div></form>${musicTable(index.rows.slice(0,10))}<p>${link('/allertijden','Bekijk de volledige ranglijst aller tijden')}</p><h2>Top 2000 per jaar</h2><p class="links">${[...new Set([String(index.featured), ...index.years])].map(yearLink).join(' ')}</p></div></div></main><div class="archive">${footer()}</div></div>`;
}

export function homepageHead() {
  return meta('/',homeTitle,homeDescription) + jsonScript({ '@context':'https://schema.org', '@type':'WebSite', name:'Top 2000 Allertijden', alternateName:'Top2000 Allertijden', url:siteOrigin+'/', inLanguage:'nl', description:homeDescription, author:{ '@type':'Person', name:'Jeffrey Mooiweer' } });
}
