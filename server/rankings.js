// An edition must contain the entire permutation, not just 2,000 non-empty cells.
export function validateEditions(songs, { firstYear, minimumLatest } = {}) {
  const editions = new Map(), ids = new Set();
  for (const song of songs) {
    if (!song.id || ids.has(song.id)) throw new Error('Duplicate or missing recording ID');
    ids.add(song.id);
    for (const [year, rank] of Object.entries(song.rankings)) {
      if (!/^\d{4}$/.test(year)) throw new Error('Invalid edition year');
      if (!editions.has(year)) editions.set(year, { year: Number(year), ranks: new Set(), invalid: 0, duplicates: 0 });
      const entry = editions.get(year);
      if (rank == null) continue;
      if (!Number.isInteger(rank) || rank < 1 || rank > 2000) entry.invalid++;
      else if (entry.ranks.has(rank)) entry.duplicates++;
      else entry.ranks.add(rank);
    }
  }

  const years = [...editions.keys()].map(Number).sort((a, b) => a - b);
  const first = firstYear ?? years[0];
  const latest = years.at(-1);
  if (!years.length || years[0] !== first || latest < (minimumLatest ?? first)) {
    throw new Error('Missing historical editions');
  }
  for (let year = first; year <= latest; year++) {
    const data = editions.get(String(year));
    const unique = data?.ranks.size ?? 0;
    if (unique !== 2000 || data.invalid || data.duplicates) {
      const error = new Error('Incomplete or invalid edition ' + year);
      error.validation = { year, unique, missing: 2000 - unique, invalid: data?.invalid ?? 0, duplicates: data?.duplicates ?? 0 };
      throw error;
    }
  }
  return { first, latest, editions: years.length, positions: years.length * 2000, songs: songs.length };
}

export function calculateRankings(rawSongs, options) {
    return rankValidatedCatalog(rawSongs, options).songs;
}

export function rankValidatedCatalog(rawSongs, options) {
    const validation = validateEditions(rawSongs, options);
    const effectiveAllTimeYear = validation.latest;
    const calculateScoreForYear = (rank) => {
        if (rank !== null && rank !== undefined && rank > 0 && rank <= 2000) {
            return 2001 - rank;
        }
        return 0;
    };

    const calculateAllTimeScore = (song, limitYear) => {
        let score = 0;
        Object.entries(song.rankings).forEach(([yearStr, rank]) => {
            const year = parseInt(yearStr);
            if (limitYear !== undefined && year > limitYear) return;
            score += calculateScoreForYear(rank);
        });
        return score;
    };

    // Calculate scores
    let scoredSongs = rawSongs.map(song => {
      const totalScore = calculateAllTimeScore(song, effectiveAllTimeYear);
      const previousTotalScore = calculateAllTimeScore(song, effectiveAllTimeYear - 1);

      return {
          ...song,
          totalScore,
          previousTotalScore
      };
    });

    // Assign All-Time Ranks (Current Safe Year)
    scoredSongs.sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0));
    scoredSongs = scoredSongs.map((song, index) => ({
      ...song,
      allTimeRank: index + 1
    }));

    // Assign All-Time Ranks (Previous Safe Year)
    const prevSorted = [...scoredSongs].sort((a, b) => (b.previousTotalScore || 0) - (a.previousTotalScore || 0));

    const prevRankMap = new Map();
    prevSorted.forEach((song, index) => {
        if ((song.previousTotalScore || 0) > 0) {
            prevRankMap.set(song.id, index + 1);
        }
    });

    // Merge back
    const songs = scoredSongs.map(song => {
        const { previousTotalScore, ...rest } = song;
        return {
            ...rest,
            previousAllTimeRank: prevRankMap.get(song.id)
        };
    });
    return { songs, validation };
}

export async function fetchRankings() {
    const WIKI_API_URL = "https://nl.wikipedia.org/w/api.php";
    const PAGE_TITLE = "Lijst_van_Radio_2-Top_2000's";

    const params = new URLSearchParams({
      action: 'parse',
      page: PAGE_TITLE,
      prop: 'text|revid',
      format: 'json',
      origin: '*'
    });

    const response = await fetch(`${WIKI_API_URL}?${params.toString()}`, {
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent': 'Top2000-Alltime/2.0 (https://top2000allertijden.nl)'
      }
    });

    if (!response.ok) throw new Error("Wikipedia HTTP " + response.status);
    const data = await response.json();

    if (!data.parse || !data.parse.text) {
      throw new Error("Invalid Wikipedia response structure");
    }

    if (!Number.isSafeInteger(data.parse.revid) || data.parse.revid <= 0) throw new Error('Missing Wikipedia revision');
    try {
      return { songs: parseRankings(data.parse.text['*']), revision: data.parse.revid };
    } catch (error) {
      error.revision = data.parse.revid;
      throw error;
    }
}

export function parseRankings(htmlContent) {

    // Find the right table
    // Strategy: Split by <table>...</table>, count max <th> or cells looking like years

    const tableRegex = /<table[^>]*>([\s\S]*?)<\/table>/gi;
    let match;
    let targetTableRows = [];
    let maxCols = 0;

    while ((match = tableRegex.exec(htmlContent)) !== null) {
        const tableContent = match[1];
        // Split rows
        const rows = tableContent.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
        if (!rows || rows.length < 5) continue;

        // Count cols in first few rows
        let currentMax = 0;
        for(let r=0; r<Math.min(3, rows.length); r++) {
            const cells = rows[r].match(/<(td|th)[^>]*>/gi);
            if (cells) currentMax = Math.max(currentMax, cells.length);
        }

        if (currentMax > 20 && currentMax > maxCols) {
            maxCols = currentMax;
            targetTableRows = rows;
        }
    }

    if (targetTableRows.length === 0) {
        throw new Error('Wikipedia table not found');
    }

    // Process Rows
    // Helper to strip tags
    const stripTags = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
    const cleanCell = (cellHtml) => {
        // Remove refs, style, script
        let cleaned = cellHtml
            .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, '')
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<span class="sortkey"[^>]*>[\s\S]*?<\/span>/gi, '');
        return stripTags(cleaned);
    };

    let yearColumnMap = {}; // { colIndex: yearString }
    let artistIdx = -1;
    let titleIdx = -1;
    let releaseYearIdx = -1;
    let headerRowIndex = 0;

    // Scan for headers
    for(let r=0; r < Math.min(targetTableRows.length, 5); r++) {
        const rowHtml = targetTableRows[r];
        // Extract cells content
        const cellsMatch = rowHtml.match(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi);
        if (!cellsMatch) continue;

        const cells = cellsMatch.map(c => {
            const inner = c.match(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/i);
            return inner ? inner[2] : '';
        });

        cells.forEach((cellContent, idx) => {
            const text = cleanCell(cellContent).toLowerCase();

            if (text.includes('artiest')) artistIdx = idx;
            if (text.includes('titel') || text === 'nummer') titleIdx = idx;

            if (text === 'jaar' && !text.match(/\d/)) {
                releaseYearIdx = idx;
            }

            // Year Detection
            const yearMatch = text.match(/(?:'|’|^)?(\d{2,4})\b/);
            if (yearMatch) {
                let y = parseInt(yearMatch[1]);
                if (y < 100) y = y >= 90 ? 1900 + y : 2000 + y;

                if (y >= 1999 && y <= new Date().getUTCFullYear() + 1) {
                    yearColumnMap[idx] = y.toString();
                }
            }
        });

        if (Object.keys(yearColumnMap).length > 5) {
            headerRowIndex = r;
            break;
        }
    }

    if (artistIdx === -1) artistIdx = 2;
    if (titleIdx === -1) titleIdx = 1;

    const songs = [];

    for (let i = headerRowIndex + 1; i < targetTableRows.length; i++) {
        const rowHtml = targetTableRows[i];
        // Extract cells content
        // Note: This regex is simple and might fail on nested tags or specific layouts,
        // but for Wikipedia table rows usually <td> content </td> it works ok.
        const cellsMatch = rowHtml.match(/<td[^>]*>([\s\S]*?)<\/td>/gi);
        if (!cellsMatch || cellsMatch.length < Math.max(artistIdx, titleIdx)) continue;

        const cells = cellsMatch.map(c => {
             const inner = c.match(/<td[^>]*>([\s\S]*?)<\/td>/i);
             return inner ? inner[1] : '';
        });

        const artist = cleanCell(cells[artistIdx] || '');
        const title = cleanCell(cells[titleIdx] || '');

        if (!artist || !title) continue;

        let releaseYear = 0;
        if (releaseYearIdx !== -1) {
            const val = cleanCell(cells[releaseYearIdx] || '');
            const y = parseInt(val);
            if (!isNaN(y) && y > 1900 && y < 2100) releaseYear = y;
        }

        const rankings = {};
        let hasData = false;

        Object.keys(yearColumnMap).forEach((colIdxStr) => {
            const colIdx = parseInt(colIdxStr);
            const year = yearColumnMap[colIdx];
            const val = cleanCell(cells[colIdx] || '');

            if (/^(?:\d{1,4}|\d\.\d{3})$/.test(val)) {
                const num = Number(val.replace('.', ''));
                rankings[year] = num;
                hasData = true;
            } else {
                if (/\d/.test(val)) throw new Error('Unrecognized ranking in ' + year);
                rankings[year] = null;
            }
        });

        if (hasData) {
            const id = `${artist}-${title}`.toLowerCase().replace(/[^a-z0-9]/g, '-');
            songs.push({
                id,
                artist,
                title,
                releaseYear,
                rankings
            });
        }
    }

    return songs;
}
