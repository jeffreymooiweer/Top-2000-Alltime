import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { escape, format, link, pager, table } from './archive-html.js';
import { pageSize } from './archive-index.js';
import { comparisonPath, yearPath } from '../utils/archivePaths.js';

const year = 2026;
const base = yearPath(year);
const source = 'https://www.nporadio2.nl/nieuws/top2000/d5bb01d3-85db-431c-ba25-75c7de179321/dit-is-de-npo-radio-2-top-2000-lijst-van-2026';
let publishedRows;

// The official release supplies positions until Wikipedia links the entire edition to the archive.
async function readPublishedRows() {
  const bytes = await readFile(join(process.cwd(), 'server/data/npo-2026.json.gz'));
  return JSON.parse(gunzipSync(bytes)).map(([title, artist], i) => ({
    rank: i + 1, title, artist, searchable: (title + ' ' + artist).toLocaleLowerCase('nl'),
  }));
}

export async function publishedEdition(index, page, query) {
  publishedRows ??= readPublishedRows().catch(error => { publishedRows = undefined; throw error; });
  const rows = await publishedRows;
  const term = query.trim().slice(0, 160);
  const words = term.toLocaleLowerCase('nl').split(/\s+/).filter(Boolean);
  const results = words.length ? rows.filter(row => words.every(word => row.searchable.includes(word))) : rows;
  const start = (page - 1) * pageSize;
  if (page < 1 || (page > 1 && start >= results.length)) return;

  const slice = results.slice(start, start + pageSize);
  const range = slice.length ? 'Posities ' + format(slice[0].rank) + ' t/m ' + format(slice.at(-1).rank) : '';
  const crumbs = [['/jaarlijsten', 'Jaarlijsten']];
  if (page > 1) crumbs.push([base, 'Top 2000 van 2026']);
  const pages = pager(base, page, results.length, term ? '?q=' + encodeURIComponent(term) : '');
  const search = '<form class="archive-search" action="' + base + '" role="search">' +
    '<label for="edition-query">Zoek in de Top 2000 van 2026</label><div><input id="edition-query" type="search" name="q" maxlength="160" placeholder="Artiest of nummer" value="' +
    escape(term) + '"><button>Zoeken</button></div></form>';
  const list = table(['Positie', 'Nummer', 'Artiest'], slice.map(row => [format(row.rank), escape(row.title), escape(row.artist)]));
  return {
    heading: page === 1 ? 'Top 2000 van 2026' : 'Top 2000 van 2026 · ' + range,
    title: page === 1 ? 'Top 2000 lijst 2026 – zoek in alle 2.000 nummers' : 'Top 2000 van 2026 – ' + range,
    description: 'Bekijk de volledige Top 2000 van 2026. Zoek een artiest of plaat, van Bohemian Rhapsody van Queen op 1 tot Touch Me van The Doors op 2.000.',
    intro: 'Queen staat met Bohemian Rhapsody op 1. Dolly Parton haalt met Jolene de top tien op plek 10. Op 14 december maakte NPO Radio 2 alle 2.000 noteringen bekend.',
    crumbs,
    body: search + (term ? '<p>' + format(results.length) + ' resultaten voor ‘' + escape(term) + '’. ' + link(base, 'Toon de hele lijst') + '</p>' : '') +
      (slice.length ? '<h2>' + range + '</h2>' + pages + list + pages : '') +
      '<p>' + link(source, 'Download de officiële lijst als PDF of Excel bij NPO Radio 2') + '.</p>' +
      '<p>De ' + link(comparisonPath, 'vergelijking met 1999') + ' loopt tot en met ' + escape(index.latest) + '.</p>',
  };
}
