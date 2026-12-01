export function exportPlaylist(songs, corsHeaders, year, format) {
  // 2. Filter/Sort
  let filteredSongs = [...songs];

  if (year && year !== 'all-time' && year !== 'Allertijden') {
      const yearKey = year.toString();

      // Filter
      filteredSongs = filteredSongs.filter(s =>
          s.rankings[yearKey] !== null && s.rankings[yearKey] !== undefined
      );

      // Sort
      filteredSongs.sort((a, b) => {
          const rankA = a.rankings[yearKey] || 9999;
          const rankB = b.rankings[yearKey] || 9999;
          return rankA - rankB;
      });
  } else {
      // All-time
      filteredSongs.sort((a, b) => (a.allTimeRank || 9999) - (b.allTimeRank || 9999));
  }

  // 3. Generate Output
  const yearLabel = (year === 'all-time' || !year) ? 'Allertijden' : year;

  if (format === 'json') {
      const playlist = {
          title: `Top 2000 ${yearLabel}`,
          description: `NPO Radio 2 / Top 2000 Allertijden - Export Date: ${new Date().toISOString()}`,
          tracks: filteredSongs.map(song => ({
              title: song.title,
              artist: song.artist,
              album: song.releaseYear ? `Year: ${song.releaseYear}` : undefined
          }))
      };

      const filename = `Top2000-${yearLabel}.json`;
      return new Response(JSON.stringify(playlist, null, 2), {
          headers: {
              ...corsHeaders,
              'Content-Type': 'application/json; charset=utf-8',
              'Content-Disposition': `attachment; filename="${filename}"`
          }
      });
  }

  // Default: XSPF (XML)
  const escapeXml = (unsafe) => {
      if (!unsafe) return '';
      return unsafe.toString()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
  };

  const xmlParts = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<playlist version="1" xmlns="http://xspf.org/ns/0/">',
    `  <title>Top 2000 ${yearLabel}</title>`,
    `  <creator>NPO Radio 2 / Top 2000 Allertijden</creator>`,
    `  <date>${new Date().toISOString()}</date>`,
    '  <trackList>'
  ];

  filteredSongs.forEach(song => {
      xmlParts.push('    <track>');
      xmlParts.push(`      <title>${escapeXml(song.title)}</title>`);
      xmlParts.push(`      <creator>${escapeXml(song.artist)}</creator>`);
      if (song.releaseYear) {
           xmlParts.push(`      <annotation>Year: ${song.releaseYear}</annotation>`);
      }
      xmlParts.push('    </track>');
  });

  xmlParts.push('  </trackList>');
  xmlParts.push('</playlist>');

  const xmlContent = xmlParts.join('\n');
  const filename = `Top2000-${yearLabel}.xspf`;

  return new Response(xmlContent, {
      headers: {
          ...corsHeaders,
          'Content-Type': 'application/xspf+xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`
      }
  });
}
