import { coverThumbnail } from '../utils/imageSizes.js';
import { artistPath, comparisonPath, firstEdition, pagePath, siteOrigin, songPath, yearPath } from '../utils/archivePaths.js';
import { hasEditionComparison, pageSize } from './archive-index.js';
import { coverImage, escape, format, link, musicCards, official, pager, songLink, table, wiki, yearLink } from './archive-html.js';

const yearHub = ['/jaarlijsten','Jaarlijsten'];
const artistHub = ['/artiesten','Artiesten'];
const label = song => song.title + ' – ' + song.artist;

function leaderTable(index, years) {
  return table(['Editie','Nummer 1','Artiest'], years.map(year => {
    const song = index.editions.get(year)[0];
    return [yearLink(year), songLink(song), link(artistPath(song.artist),song.artist)];
  }));
}

export function yearOverview(index, mediaFor) {
  const announced = !index.editions.has(String(index.featured)) ?
    `<a class="calendar-link" href="${yearPath(index.featured)}"><span class="calendar-year">${index.featured}</span><span>Stemweek en uitzending</span><span aria-hidden="true">›</span></a>` : '';
  const cards = index.years.map(year => {
    const winner = index.editions.get(year)[0];
    return `<li class="edition-card"><a class="edition-link" href="${yearPath(year)}" aria-label="Bekijk de Top 2000 van ${year}"><strong>${year}</strong><span aria-hidden="true">›</span></a>
      <div class="edition-winner"><div class="edition-cover">${coverImage(winner, mediaFor(winner))}</div><div><small>Nummer 1</small>${songLink(winner)}<span>${link(artistPath(winner.artist),winner.artist)}</span></div></div></li>`;
  }).join('');
  const first = hasEditionComparison(index) ? ` Of vergelijk ${link(comparisonPath, 'de eerste Top 2000 met de editie van ' + index.latest)}.` : '';
  return { heading:'Top 2000 jaarlijsten vanaf 1999', description:`Alle ${index.years.length} complete edities van de Top 2000 van NPO Radio 2. Kies een jaar voor alle 2.000 noteringen en bekijk wie er op nummer 1 stond.`,
    intro:`Kies een editie voor alle 2.000 platen. Bekijk ook ${link('/statistieken#nummers-1-per-jaar', 'de nummers 1 en 2 van elk jaar')}.${first}`,
    body:announced+'<ul class="edition-grid">'+cards+'</ul>' };
}

export function editionCalendar(index) {
  const announcement = 'https://www.nporadio2.nl/nieuws/top2000/863f9980-b7c1-42e8-aa02-e8cba4dd074e/dit-is-de-top-10-van-de-npo-radio-2-top-2000-van-2026';
  // This announcement is separate from the complete editions used for archive scores.
  const announced = [
    ['Queen', 'Bohemian Rhapsody'], ['Billy Joel', 'Piano Man'], ['Eagles', 'Hotel California'],
    ['Coldplay', 'Fix You'], ['Pearl Jam', 'Black'], ['Boudewijn de Groot', 'Avond'],
    ['Danny Vera', 'Roller Coaster'], ['Led Zeppelin', 'Stairway to Heaven'],
    ['Pink Floyd', 'Wish You Were Here'], ['Dolly Parton', 'Jolene'],
  ];
  const rows = announced.map(([artist, title], position) => {
    const song = index.recordings.get(songPath({ artist, title }));
    return [String(position + 1), song ? songLink(song) : escape(title), escape(artist), song?.rankings['2025'] ?? '–'];
  });
  return { heading:'Top 2000 van 2026', title:'Top 2000 2026 – de officiële top 10 en de datum van de volledige lijst', crumbs:[yearHub],
    description:'Bekijk de officiële top 10 van de Top 2000 van 2026. Queen staat op 1 en Jolene stijgt van 98 naar 10. De volledige lijst verschijnt op 14 december.',
    intro:'Queen staat met Bohemian Rhapsody voor de 23e keer op nummer 1. Jolene van Dolly Parton stijgt van plek 98 naar 10 en haalt voor het eerst de top tien.',
    body:'<h2>De officiële top 10 van 2026</h2>' + table(['2026','Nummer','Artiest','2025'], rows) +
      `<p>${link(announcement, 'Bekijk de bekendmaking van NPO Radio 2 op 7 december')}.</p>` +
      '<h2>Wanneer verschijnt de volledige Top 2000?</h2><p>NPO Radio 2 publiceert de 2.000 noteringen op maandag 14 december tussen 12.30 en 13.00 uur. Vanaf woensdag 9 december om 13.00 uur kun je op ' +
      link('https://staatieindetop2000.nl/', 'Staat ie in de Top 2000?') + ' al opzoeken of je favoriet de lijst heeft gehaald.</p>' +
      '<p>De uitzending begint om middernacht op eerste kerstdag. De nummer 1 hoor je op 31 december vlak voor de jaarwisseling.</p>' +
      `<p class="actions">${link(yearPath(index.latest),'Bekijk de volledige Top 2000 van '+index.latest)}</p><h2>Wie won de afgelopen drie complete edities?</h2>` +
      leaderTable(index,index.years.slice(0,3)) };
}

function editionChanges(index, year, chart) {
  const prior = String(Number(year) - 1);
  if (!index.editions.has(prior)) return '';
  const returning = chart.filter(song => song.rankings[prior] > 0 && song.rankings[prior] <= 2000);
  const movement = song => song.rankings[prior] - song.rankings[year];
  returning.sort((a,b) => movement(b) - movement(a));
  const rows = [];
  function addMovement(label, difference) {
    for (const song of returning.filter(item => movement(item) === difference)) {
      rows.push([label, songLink(song), link(artistPath(song.artist),song.artist),
        format(song.rankings[prior]) + ' → ' + format(song.rankings[year])]);
    }
  }
  if (returning.length) {
    if (movement(returning[0]) > 0) addMovement('Grootste stijger', movement(returning[0]));
    if (movement(returning.at(-1)) < 0) addMovement('Grootste daler', movement(returning.at(-1)));
  }
  const entrant = chart.find(song => !song.rankings[prior] || song.rankings[prior] > 2000);
  if (entrant) {
    const earlier = index.years.filter(y => y < prior).some(y => entrant.rankings[y] > 0 && entrant.rankings[y] <= 2000);
    rows.push([earlier ? 'Hoogste binnenkomer (terugkeer)' : 'Hoogste binnenkomer (debuut)', songLink(entrant),
      link(artistPath(entrant.artist),entrant.artist), '— → ' + format(entrant.rankings[year])]);
  }
  return rows.length ? '<h2>Stijgers, dalers en binnenkomers in ' + year + '</h2><p>Vergeleken met de ' +
    yearLink(prior) + '. Bij een gedeeld record zie je alle betrokken platen.</p>' +
    table(['Wat viel op?','Nummer','Artiest','Van → naar'],rows) : '';
}

export function ranking(index, year, page, mediaFor) {
  const songs = year ? index.editions.get(year) : index.rows;
  if (!songs || page < 1 || page > Math.ceil(songs.length/pageSize)) return;
  const base = year ? yearPath(year) : '/allertijden', start = (page-1)*pageSize, slice = songs.slice(start,start+pageSize);
  const name = year ? 'Top 2000 ' + year : 'Top 2000-lijst aller tijden';
  const range = `posities ${format(start+1)} t/m ${format(start+slice.length)}`;
  const inaugural = year === firstEdition && page === 1;
  const heading = inaugural ? 'De eerste Top 2000 van 1999' : page === 1 ? name : name + ' · ' + range;
  const crumbs = year ? [yearHub] : [];
  if (page > 1) crumbs.push([base,name]);
  let title, description, detail;
  if (page > 1) {
    description = `${name}, ${range}. Van ${label(slice[0])} tot ${label(slice.at(-1))}. Bekijk de noteringen en de geschiedenis van elke plaat.`;
    detail = `Op plek ${format(start+1)} staat ${songLink(slice[0])} van ${escape(slice[0].artist)}. Deze pagina loopt door tot plek ${format(start+slice.length)}.`;
    detail += ` ${link(base, year ? 'Bekijk de Top 2000 van ' + year + ' vanaf nummer 1' : 'Bekijk de ranglijst aller tijden vanaf nummer 1')}.`;
  } else if (year) {
    title = inaugural ? 'Top 2000 van 1999 – de eerste lijst met alle 2.000 nummers' : `Top 2000 van ${year} – de complete lijst met 2.000 nummers`;
    description = inaugural
      ? `Zoek in de eerste Top 2000 uit 1999, van ${label(songs[0])} op 1 tot ${label(songs.at(-1))} op 2.000. Bekijk alle noteringen.`
      : `De volledige Top 2000 van ${year}, met alle 2.000 nummers. ${label(songs[0])} staat op nummer 1. Bekijk de posities en vergelijk met andere edities.`;
    detail = `${songLink(songs[0])} van ${escape(songs[0].artist)} staat op nummer 1 in ${year}. ${songLink(songs[1])} en ${songLink(songs[2])} maken de top drie compleet.`;
    if (hasEditionComparison(index) && (inaugural || year === index.latest)) {
      detail += ` ${link(comparisonPath, 'Welke platen uit 1999 staan ook in de Top 2000 van ' + index.latest + '?')}`;
    }
  } else {
    description = `De Top 2000 aller tijden op basis van ${index.years.length} jaarlijsten. Vergelijk ${format(songs.length)} nummers op hun totaalscore sinds ${index.years.at(-1)}.`;
    detail = `${songLink(songs[0])} van ${escape(songs[0].artist)} leidt met ${format(songs[0].totalScore)} punten. De ranglijst telt de punten van elke editie bij elkaar op. ${link('/over-de-lijst','Zo werkt de puntentelling')}.`;
  }
  const adjacent = year && page === 1 ? index.years.filter(y => Math.abs(Number(y)-Number(year)) === 1).map(yearLink) : [];
  const changes = inaugural
    ? `<p>De eerste Top 2000 telde af vanaf ${songLink(songs.at(-1))} van ${escape(songs.at(-1).artist)}. ${link(pagePath(base, Math.ceil(songs.length / pageSize)) + '#positie-2000', 'Ga naar nummer 2.000')} of bekijk ${link(official + '?edition=top-2000-van-1999-12-25', 'de editie van 1999 bij NPO Radio 2')}.</p>`
    : year && page === 1 ? editionChanges(index,year,songs) : '';
  const pages = pager(base,page,songs.length);
  const related = adjacent.length ? '<p class="links">Aangrenzende edities '+adjacent.join(' ')+'</p>' : '';
  const notes = `<details class="archive-notes"><summary>${year ? 'Over de editie van ' + year : 'Over de lijst aller tijden'}</summary><div>${changes || '<p>'+link('/over-de-lijst','Bronnen en puntentelling')+'</p>'}${related}<p>${link('/export/top2000-'+(year || 'all-time')+'.xspf','Download als XSPF')}</p></div></details>`;
  return { heading, title, description, intro: detail, crumbs,
    body: notes + `<details class="archive-notes"><summary>Bladeren per 100 posities</summary>${pages}</details>`,
    chart: { year:year || 'all-time', start:start + 1, count:slice.length, range:range[0].toUpperCase()+range.slice(1), cards:musicCards(slice,year,mediaFor), pager:pages } };
}

function letters(index, current) {
  return [...index.letters.keys()].sort().map(letter => `<a href="/artiesten/${letter}"${letter === current ? ' aria-current="page"' : ''}>${letter.toUpperCase()}</a>`).join(' ');
}

export function artistDirectory(index, letter) {
  if (letter && !index.letters.has(letter)) return;
  const heading = letter ? 'Top 2000-artiesten met ' + letter.toUpperCase() : 'Artiesten in de Top 2000';
  if (!letter) {
    const most = [...index.artists.values()].sort((a,b) => b.songs.length-a.songs.length).slice(0,15);
    return { heading, description:'Zoek Top 2000-artiesten op naam. Ontdek welke nummers van een artiest de lijst haalden, van de eerste editie tot de laatste.',
      intro:'Zoek je favoriete artiest op beginletter en bekijk alle nummers en noteringen.', body:`<nav class="letters" aria-label="Kies een beginletter">${letters(index)}</nav><h2>Artiesten met de meeste verschillende nummers</h2>` +
      table(['Artiest','Aantal nummers'],most.map(a => [link(a.path,a.name),a.songs.length])) };
  }
  const group = index.letters.get(letter);
  return { heading, crumbs:[artistHub], description:`Alle ${group.length} artiestennamen onder ${letter.toUpperCase()} in het Top 2000-archief. Kies een artiest voor alle nummers en noteringen.`,
    body:`<nav class="letters" aria-label="Andere beginletter">${letters(index,letter)}</nav><ul class="directory">${group.map(a => `<li>${link(a.path,a.name)} <small>(${a.songs.length})</small></li>`).join('')}</ul>` };
}

export function artistPage(index, artist, mediaFor) {
  const first = artist.songs[0];
  const appearances = index.years.map(year => [year,artist.songs.filter(song => song.rankings[year] > 0 && song.rankings[year] <= 2000).length]);
  const max = Math.max(...appearances.map(([,n])=>n));
  const topYears = appearances.filter(([,n]) => n === max);
  const best = [];
  let peak = Infinity;
  for (const song of artist.songs) for (const year of index.years) {
    const rank = song.rankings[year];
    if (!rank || rank > peak) continue;
    if (rank < peak) { peak=rank; best.length=0; }
    best.push([song,year]);
  }
  best.sort((a,b) => a[1].localeCompare(b[1]));
  const heading = artist.name + ' in de Top 2000';
  const count = artist.songs.length, text = count === 1 ? '1 nummer' : count + ' nummers';
  const lead = `${escape(artist.name)} staat met ${text} in het archief. ${songLink(first)} verzamelde ${format(first.totalScore)} punten en staat daarmee op plek ${format(first.allTimeRank)} in de lijst aller tijden.`;
  const peakText = best.length ? `<p>De hoogste jaarpositie is <strong>${peak}</strong>, voor het eerst bereikt met ${songLink(best[0][0])} in ${yearLink(best[0][1])}.</p>` : '';
  return { heading, crumbs:[artistHub, ['/artiesten/'+artist.letter,artist.letter.toUpperCase()]], description:`${text} van ${artist.name} in de Top 2000. Bekijk de jaarposities en punten van ${first.title}${count > 1 ? ' en de overige nummers' : ''}.`,
    intro:lead, body:peakText+'<h2>Nummers op volgorde van allertijdenpositie</h2>'+musicCards(artist.songs,null,mediaFor)+
    (max ? `<h2>In welke editie stonden de meeste nummers?</h2><p>Het maximum is ${max} ${max===1?'nummer':'nummers'} in één editie. ${topYears.length===1?'Dat was in':'Dat gebeurde in'} ${topYears.map(([y])=>link(yearPath(y),y)).join(', ')}.</p>` : '') };
}

export function songPage(index, song, media) {
  const artist = index.artists.get(artistPath(song.artist));
  const history = index.years.filter(y => Number.isInteger(song.rankings[y]) && song.rankings[y] > 0 && song.rankings[y] <= 2000);
  const peak = Math.min(...history.map(y=>song.rankings[y]));
  const peakYears = history.filter(y=>song.rankings[y]===peak);
  const heading = song.title + ' – ' + song.artist;
  const description = history.length ? `${song.title} van ${song.artist} stond in ${history.length} ${history.length===1?'editie':'edities'} van de Top 2000. Hoogste positie: ${peak} (${peakYears.at(-1)}). Bekijk alle jaren en de allertijdenscore.` : `Bekijk ${heading} in het Top 2000-archief en volg de jaarposities zodra de volledige editie is opgenomen.`;
  const lead = `<strong>${escape(song.title)}</strong> van ${link(artist.path,song.artist)}`;
  const peakLinks = peakYears.length <= 3 ? peakYears.map(yearLink).join(', ') : yearLink(peakYears.at(-1)) + ' en nog ' + (peakYears.length - 1) + ' andere edities';
  const historyText = history.length ? `${lead} verscheen voor het eerst in de ${yearLink(history.at(-1))}, op plek ${format(song.rankings[history.at(-1)])}. De hoogste notering is <strong>${format(peak)}</strong>, ${peakYears.length===1?'in':'bereikt in'} ${peakLinks}.` : `${lead} is opgenomen in het archief.`;
  const group = artist.songs.filter(s=>s.id!==song.id).slice(0,5);
  const position = song.allTimeRank;
  const neighbors = [index.rows[position-2],index.rows[position]].filter(Boolean);
  const recording = { '@type':'MusicRecording', name:song.title, url:siteOrigin+songPath(song), byArtist:{ '@id':siteOrigin+artist.path+'#artiest', name:song.artist, url:siteOrigin+artist.path } };
  const action = '/?weergave=interactief&song='+encodeURIComponent(song.id);
  let artwork = '';
  if (media?.[1]) {
    const original = media[1], thumbnail = coverThumbnail(original, 208);
    const fallback = thumbnail === original ? '' : ` data-original="${escape(original)}" onerror="this.onerror=null;this.src=this.dataset.original"`;
    artwork = `<img class="record-cover" src="${escape(thumbnail)}"${fallback} alt="Hoes bij ${escape(song.title)}" width="160" height="160" decoding="async">`;
  }
  const player = media?.[2] ? `<div class="record-player"><span>Luister naar een fragment</span><audio controls preload="none" aria-label="Fragment van ${escape(song.title)}" src="${escape(media[2])}"></audio></div>` : '';
  const editions = index.years.map(year => {
    const rank = song.rankings[year];
    const listed = rank > 0 && rank <= 2000;
    const url = listed ? pagePath(yearPath(year), Math.ceil(rank/pageSize)) + '#positie-' + rank : yearPath(year);
    const text = listed ? 'Plek ' + format(rank) : 'Buiten de lijst';
    return `<li><a href="${url}" aria-label="${year}, ${text}"${listed && rank === peak ? ' class="record-peak"' : ''}><span>${year}</span><strong>${listed ? format(rank) : '—'}</strong></a></li>`;
  }).join('');
  return { heading, title:`${song.title} van ${song.artist} in de Top 2000 | Posities per jaar`, description, crumbs:[artistHub,[artist.path,artist.name]], entity:recording, artwork,
    intro:historyText, body:`<div class="record-media">${player}<p class="actions">${link(action,'Bekijk de grafiek van deze plaat')}</p></div><dl class="facts"><div><dt>Allertijdenpositie</dt><dd>${link(pagePath('/allertijden',Math.ceil(position/pageSize))+'#positie-'+position,format(position))}</dd></div><div><dt>Totaalscore</dt><dd>${format(song.totalScore)}</dd></div><div><dt>Edities</dt><dd>${history.length}</dd></div>${song.releaseYear>0?'<div><dt>Uitgebracht</dt><dd>'+escape(song.releaseYear)+'</dd></div>':''}</dl>`+
      '<h2>Alle Top 2000-noteringen</h2><p>Kies een jaar om naar de positie in de lijst te gaan. Een streepje betekent dat de plaat dat jaar buiten de Top 2000 viel.</p><ol class="record-history">'+editions+'</ol>'  + (group.length?`<h2>Meer van ${escape(artist.name)}</h2><p class="links">${group.map(songLink).join(' ')}</p>`:'')+
      `<h2>Naast deze plaat in de lijst aller tijden</h2><ul>${neighbors.map(s=>`<li>${format(s.allTimeRank)}. ${songLink(s)} · ${escape(s.artist)}</li>`).join('')}</ul>` };
}

export function records(index) {
  const wins = new Map();
  for (const year of index.years) {
    const winner = index.editions.get(year)[0];
    if (!wins.has(winner)) wins.set(winner,[]);
    wins.get(winner).push(year);
  }
  const latest = index.editions.get(index.latest), previous = index.years[1];
  const rises = latest.filter(s=>s.rankings[previous]>s.rankings[index.latest] && s.rankings[previous]<=2000)
    .sort((a,b)=>(b.rankings[previous]-b.rankings[index.latest])-(a.rankings[previous]-a.rankings[index.latest])).slice(0,10);
  const podium = table(['Editie', 'Nummer 1', 'Nummer 2'], index.years.map(year => {
    const [winner, runnerUp] = index.editions.get(year);
    return [yearLink(year), songLink(winner) + ' · ' + escape(winner.artist), songLink(runnerUp) + ' · ' + escape(runnerUp.artist)];
  }));
  const comparison = hasEditionComparison(index) ? `<p>${link(comparisonPath, 'Vergelijk de top tien van 1999 met de lijst van ' + index.latest)}.</p>` : '';
  return { heading:'Top 2000-statistieken en records', description:`Welke plaat stond het vaakst op nummer 1? Bekijk alle winnaars sinds 1999 en de grootste stijgers van ${index.latest}.`,
    intro:`In ${index.years.length} edities stonden ${wins.size} verschillende nummers op de eerste plaats. Bekijk de winnaars en de grootste stijgers.`, body: '<h2>Welke nummers wonnen de Top 2000?</h2>' +
    table(['Nummer','Artiest','Keer op 1','Edities'],[...wins].sort((a,b)=>b[1].length-a[1].length).map(([s,ys])=>[songLink(s),link(artistPath(s.artist),s.artist),ys.length,ys.map(y=>link(yearPath(y),y)).join(', ')])) +
    '<h2 id="nummers-1-per-jaar">De nummers 1 en 2 van de Top 2000 per jaar</h2>' + podium + comparison +
      `<h2>De grootste stijgers van ${index.latest}</h2><p>Deze nummers stonden ook in ${previous}. De stijging is het verschil tussen de twee jaarposities.</p>`+
      table(['Nummer','Artiest',previous,index.latest,'Stijging'],rises.map(s=>[songLink(s),link(artistPath(s.artist),s.artist),format(s.rankings[previous]),format(s.rankings[index.latest]),'+'+format(s.rankings[previous]-s.rankings[index.latest])])) };
}

export function methodology(index) {
  return { heading:'Hoe werkt de Top 2000-lijst aller tijden?', description:'Lees hoe de allertijdenscore wordt berekend, welke edities meetellen en waar de noteringen van de NPO Radio 2 Top 2000 vandaan komen.',
    intro:'Een plaat kan jarenlang hoog eindigen zonder ooit te winnen. De allertijdenscore laat zien welke nummers over alle edities samen de meeste punten verzamelden.', body:
    '<h2>Van jaarpositie naar punten</h2><p>Elke notering krijgt 2.001 min de positie aan punten. Nummer 1 krijgt dus 2.000 punten, nummer 100 krijgt 1.901 en nummer 2.000 krijgt er één. Buiten de lijst krijgt een plaat nul punten. Een eerste en een honderdste plaats samen leveren bijvoorbeeld 3.901 punten op.</p>' +
    '<p>We tellen de jaarpunten per nummer op en sorteren van hoog naar laag. Bij gelijke scores blijft de volgorde uit de brontabel gelden. De totaalscore telt posities en zegt niets over het precieze aantal uitgebrachte stemmen.</p>'+
    `<h2>Edities en bronnen</h2><p>Het archief bevat ${format(index.rows.length)} nummers. De complete jaarlijsten lopen van ${yearLink(index.years.at(-1))} tot en met ${yearLink(index.latest)}. Elke jaarlijst bevat alle 2.000 posities. Het vergelijkende overzicht van ${link(wiki,'de historische jaarposities op Wikipedia')} vormt de bron voor de berekening. De oorspronkelijke lijsten en de informatie over stemmen en uitzenden komen van ${link(official,'NPO Radio 2')}.</p><p>Top 2000 Allertijden is een onafhankelijk project van Jeffrey Mooiweer. Je kunt zelf een berekening volgen via ${link(songPath(index.rows[0]),index.rows[0].title)} of alle ${link('/statistieken','statistieken en records')} bekijken.</p>` };
}
