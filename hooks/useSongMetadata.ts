import { useEffect, useState } from 'react';
import { fetchSongMetadata, type Metadata } from '../services/itunesService';
import type { SongData } from '../types';

export function useSongMetadata(song: SongData, visible = true) {
  const { id, artist, title, mediaPage } = song;
  const [loaded, setLoaded] = useState<{ id: string; page: string; value: Metadata }>();
  useEffect(() => {
    if (!mediaPage || !visible) return;
    const page = mediaPage;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const value = await fetchSongMetadata(page, artist, title);
        if (active) setLoaded({ id, page, value });
      } catch {
        if (active) timer = setTimeout(load, 15000);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [id, artist, title, mediaPage, visible]);
  if (!mediaPage || song.coverUrl !== undefined || song.previewUrl !== undefined) return { coverUrl: song.coverUrl ?? null, previewUrl: song.previewUrl ?? null };
  return loaded?.id === id && loaded.page === mediaPage ? loaded.value : { coverUrl: undefined, previewUrl: undefined };
}
