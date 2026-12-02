const entities = { amp: '&', apos: "'", lt: '<', gt: '>', quot: '"', nbsp: ' ' };

export function decodeHtmlEntities(text) {
  return text.replace(/&(amp|apos|lt|gt|quot|nbsp|#\d+|#x[0-9a-f]+);/gi, (entity, name) => {
    if (name[0] !== '#') return entities[name.toLowerCase()];
    const hex = name[1].toLowerCase() === 'x';
    const code = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  }).replace(/[\s\u00a0]+/g, ' ').trim();
}

export function cleanArtist(artist) {
  // Wikipedia sometimes includes both a hidden sort key and the displayed name.
  return decodeHtmlEntities(artist).replace(/^(.+?)\s+,\s+(.+?)\s+(\2\s+\1)(?=\W|$)/iu, '$3');
}

export function cleanCatalogSong(song) {
  return { ...song, artist: cleanArtist(song.artist), title: decodeHtmlEntities(song.title) };
}
