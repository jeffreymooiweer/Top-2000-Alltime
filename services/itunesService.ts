import { API_BASE } from './api';
import { songKey } from '../utils/itunesMatch.js';

type Page = Record<string, [string | null, string | null]>;
export interface Metadata { coverUrl: string | null; previewUrl: string | null; }
const pages = new Map<string, Promise<Page>>();

function fetchPage(url: string) {
  let page = pages.get(url);
  if (!page) {
    page = fetch(url, { signal: AbortSignal.timeout(12000) }).then(response => {
      if (!response.ok) throw new Error('Media page unavailable');
      return response.json() as Promise<Page>;
    }).catch(error => { pages.delete(url); throw error; });
    pages.set(url, page);
  }
  return page;
}

export async function fetchSongMetadata(page: string, artist: string, title: string): Promise<Metadata> {
  const key = songKey(artist, title);
  const full = API_BASE + '/data/media';
  let row: Page[string] | undefined;
  if (!pages.has(full)) {
    const url = page === 'updates' ? full + '?changes=1' : '/media/' + page + '.json';
    try { row = (await fetchPage(url))[key]; } catch { /* A previous release may still be open in this tab. */ }
  }
  if (!row) row = (await fetchPage(full))[key];
  return { coverUrl: row?.[0] ?? null, previewUrl: row?.[1] ?? null };
}
