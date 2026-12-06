import { artistPath, comparisonPath, firstEdition, firstEditionGraphic, siteOrigin, yearPath } from '../utils/archivePaths.js';
import { format, link, official, songLink, table, wiki, yearLink } from './archive-html.js';

export const comparisonDownload = comparisonPath + '/gegevens.csv';

// The archive index only includes editions with all 2,000 distinct positions.
export function compareFirstEdition(index) {
  const years = index.years.filter(year => year >= firstEdition);
  const rows = index.editions.get(firstEdition).map((song, i) => {
    const listed = year => Number.isInteger(song.rankings[year]) && song.rankings[year] >= 1 && song.rankings[year] <= 2000;
    return {
      song,
      firstRank: i + 1,
      latestRank: listed(index.latest) ? song.rankings[index.latest] : null,
      appearances: years.filter(listed).length,
    };
  });
  return { rows, latest: index.latest, editionCount: years.length };
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+@-]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function comparisonCsv({ rows, latest }) {
  const columns = ['Positie ' + firstEdition, 'Artiest', 'Titel', 'Positie ' + latest, 'Aantal edities'];
  const data = rows.map(({ song, firstRank, latestRank, appearances }) =>
    [firstRank, song.artist, song.title, latestRank, appearances]);
  return '\uFEFF' + [columns, ...data].map(row => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

export function comparisonPage({ rows, latest, editionCount }) {
  const returning = rows.filter(row => row.latestRank !== null);
  const everPresent = returning.filter(row => row.appearances === editionCount).length;
  const gain = row => row.firstRank - row.latestRank;
  const climbers = returning.filter(row => gain(row) > 0).sort((a, b) => gain(b) - gain(a)).slice(0, 5);
  const track = row => songLink(row.song) + '<br>' + link(artistPath(row.song.artist), row.song.artist);
  const shareUrl = siteOrigin + comparisonPath;
  const shareText = `Welke platen uit de eerste Top 2000 stonden ook in ${latest} in de lijst? ${format(everPresent)} haalden alle ${editionCount} edities.`;
  const whatsapp = 'https://wa.me/?text=' + encodeURIComponent(shareText + ' ' + shareUrl);
  const email = 'mailto:?subject=' + encodeURIComponent('De Top 2000 van 1999, toen en nu') +
    '&body=' + encodeURIComponent(shareText + '\n\n' + shareUrl);

  const firstTen = table([firstEdition, 'Plaat en artiest', latest], rows.slice(0, 10).map(row =>
    [format(row.firstRank), track(row), row.latestRank === null ? 'Buiten de lijst' : format(row.latestRank)]));
  const changes = climbers.length ? '<h2>De grootste stijgers sinds 1999</h2>' +
    `<p>Van de platen die in beide lijsten staan, wonnen deze de meeste plaatsen tussen de eerste editie en ${latest}.</p>` +
    table(['Plaat en artiest', firstEdition, latest, 'Gestegen'], climbers.map(row =>
      [track(row), format(row.firstRank), format(row.latestRank), '+' + format(gain(row))])) : '';

  return {
    heading: `De Top 2000 van 1999 en ${latest} vergeleken`,
    title: `Welke Top 2000-platen uit 1999 staan ook in ${latest} in de lijst?`,
    description: `Van de 2.000 platen uit 1999 staan er ${format(returning.length)} ook in de Top 2000 van ${latest}. Vergelijk de top tien van toen en bekijk welke nummers het meest stegen.`,
    crumbs: [['/jaarlijsten', 'Jaarlijsten']],
    intro: `Welke platen uit ${link(yearPath(firstEdition), 'de eerste Top 2000')} bleven terugkomen? We zochten de 2.000 platen van toen op in de ${yearLink(latest)} en in alle complete edities daartussen.`,
    body: `<dl class="facts"><div><dt>Ook genoteerd in ${latest}</dt><dd>${format(returning.length)}</dd></div><div><dt>In alle ${editionCount} edities</dt><dd>${format(everPresent)}</dd></div><div><dt>Buiten de lijst in ${latest}</dt><dd>${format(rows.length - returning.length)}</dd></div></dl>` +
      `<h2>Waar staat de top 10 van 1999 in ${latest}?</h2>` + firstTen + changes +
      '<h2>Bekijk de gegevens per plaat</h2>' +
      `<p>Het bestand bevat alle 2.000 platen uit 1999, hun positie in beide jaren en het aantal complete edities waarin ze staan. Een leeg positieveld betekent dat de plaat in ${latest} buiten de lijst viel.</p>` +
      `<p class="actions">${link(comparisonDownload, 'Download de vergelijking (CSV)')}</p>` +
      `<p>We vergelijken de noteringen van dezelfde plaat in ${link(wiki, 'de historische ranglijsten op Wikipedia')}. Alleen complete jaarlijsten tellen mee. De oorspronkelijke ${link(official + '?edition=top-2000-van-1999-12-25', 'Top 2000 uit 1999')} komt van NPO Radio 2.</p>` +
      `<p class="links">${link(whatsapp, 'Deel via WhatsApp')} ${link(email, 'Deel via e-mail')} <a href="${firstEditionGraphic}" download>Download de top 3 van 1999 als afbeelding</a></p>`,
  };
}
