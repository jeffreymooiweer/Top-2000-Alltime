import type { SongData } from '../types';
import { catalogYears, unpackCatalog } from '../utils/compactCatalog.js';
import { withArchivePaths } from '../utils/archivePaths.js';
import { cleanCatalogSong } from '../utils/textUtils.js';
import { API_BASE } from './api';

const url = API_BASE + '/data/catalog';
const cacheName = 'top2000-catalog-v1';
type Catalog = { songs: SongData[]; years: string[] };
let pending: Promise<Catalog> | undefined;

async function readCatalog(): Promise<Catalog> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Catalog request failed');
    const copy = 'caches' in window ? response.clone() : null;
    const catalog = unpackCatalog(await response.json());
    if (copy) {
      void window.caches.open(cacheName).then(cache => cache.put(url, copy)).catch(() => {});
    }
    return catalog;
  } catch (error) {
    try {
      const saved = await window.caches?.match(url, { cacheName });
      if (saved) return unpackCatalog(await saved.json());
    } catch { /* Storage may be disabled or full. */ }
    try {
      const legacy = JSON.parse(localStorage.getItem('top2000_data_media_v1') || 'null');
      if (Array.isArray(legacy) && legacy.length) {
        const songs = withArchivePaths(legacy.map(cleanCatalogSong));
        return { songs, years: catalogYears(songs) };
      }
    } catch { /* The HTML archive also works without a catalog download. */ }
    throw error;
  }
}

export function loadCatalog(): Promise<Catalog> {
  pending ??= readCatalog().catch(error => {
    pending = undefined;
    throw error;
  });
  return pending;
}
