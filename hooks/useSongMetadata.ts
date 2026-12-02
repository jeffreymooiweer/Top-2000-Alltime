import { useEffect, useState } from 'react';
import { fetchSongMetadata, type Metadata } from '../services/itunesService';
import type { SongData } from '../types';

export function useSongMetadata(song: SongData, visible = true) {
  const { artist, title, coverUrl, previewUrl } = song;
  const [loaded, setLoaded] = useState<{ artist: string; title: string; value: Metadata }>();
  useEffect(() => {
    if (!visible || (coverUrl && previewUrl)) return;
    let canceled = false;
    let timer: ReturnType<typeof setTimeout>;
    let delay = 15000;

    async function load() {
      const value = await fetchSongMetadata(artist, title);
      if (canceled) return;
      setLoaded({ artist, title, value });
      if (value.retryAfter) {
        delay = Math.max(delay, value.retryAfter);
        timer = setTimeout(load, delay);
        delay = Math.min(delay * 2, 300000);
      }
    }

    timer = setTimeout(load, 100);
    return () => { canceled = true; clearTimeout(timer); };
  }, [artist, title, coverUrl, previewUrl, visible]);

  const result = loaded?.artist === artist && loaded.title === title ? loaded.value : undefined;
  return { coverUrl: coverUrl || result?.coverUrl, previewUrl: previewUrl || result?.previewUrl };
}
