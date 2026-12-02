import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { SongData } from '../types';
import SongCard from './SongCard';
import StickyNavigation from './StickyNavigation';

interface RankedListProps {
  songs: SongData[];
  year: string;
  newcomers: boolean;
  onSelect: (song: SongData) => void;
}

const overscan = 6;
const initialWindow = { start: 0, end: 16, current: 0, focused: -1, playing: -1 };

export default function RankedList({ songs, year, newcomers, onSelect }: RankedListProps) {
  const list = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState(initialWindow);
  const rankAt = (index: number) => year === 'all-time'
    ? songs[index]?.allTimeRank ?? index + 1
    : songs[index]?.rankings[year] || 0;

  const measure = useCallback(() => {
    if (!list.current || !probe.current || !songs.length) return;
    const step = probe.current.getBoundingClientRect().height;
    if (!step) return;
    const top = list.current.getBoundingClientRect().top;
    const last = songs.length - 1;
    const visible = Math.max(0, Math.min(last, Math.floor(-top / step)));
    const current = Math.max(0, Math.min(last, Math.floor((180 - top) / step)));
    const start = Math.max(0, visible - overscan);
    const end = Math.min(songs.length, visible + Math.ceil(window.innerHeight / step) + overscan + 1);
    // Keep active controls mounted when keyboard focus or audio is outside the viewport.
    const rowIndex = (element: Element | null) => Number(element?.closest('[data-index]')?.getAttribute('data-index') ?? -1);
    const focused = rowIndex(document.activeElement);
    const playing = rowIndex(list.current.querySelector('button[aria-label="Pauzeer"]'));
    setRange(old => old.start === start && old.end === end && old.current === current &&
      old.focused === focused && old.playing === playing ? old : { start, end, current, focused, playing });
  }, [songs]);

  useLayoutEffect(() => {
    let frame = 0;
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; measure(); });
    };
    measure();
    const observer = new ResizeObserver(schedule);
    if (probe.current) observer.observe(probe.current);
    observer.observe(document.body);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [measure]);

  function jump(rank: number) {
    const index = songs.findIndex((_, i) => rankAt(i) === rank);
    if (index < 0) {
      window.alert('Positie ' + rank + ' is niet gevonden in de huidige lijst.');
      return;
    }
    const step = probe.current.getBoundingClientRect().height;
    const top = window.scrollY + list.current.getBoundingClientRect().top + index * step - 130;
    window.scrollTo({ top, behavior: 'instant' });
    measure();
  }

  const indices = new Set<number>();
  for (let i = range.start; i < Math.min(range.end, songs.length); i++) indices.add(i);
  for (const i of [range.focused, range.playing]) if (i >= 0 && i < songs.length) indices.add(i);
  const previousYear = String(Number(year) - 1);

  return <>
    <StickyNavigation currentRank={rankAt(Math.min(range.current, songs.length - 1))} totalSongs={year === 'all-time' ? Math.max(songs.length, songs.at(-1)?.allTimeRank || 0) : 2000} onJump={jump} />
    <div ref={list} className="rank-list" style={{ height: 'calc(var(--rank-step) * ' + songs.length + ' - 0.75rem)' }}>
      <div ref={probe} aria-hidden="true" className="rank-probe" />
      {[...indices].sort((a, b) => a - b).map(i => {
        const song = songs[i];
        const previous = year === 'all-time' ? (newcomers ? null : song.previousAllTimeRank) : song.rankings[previousYear];
        return <div key={song.id} data-index={i} className="rank-row" style={{ top: 'calc(var(--rank-step) * ' + i + ')' }}>
          <SongCard song={song} rank={rankAt(i)} previousRank={previous} onSelect={onSelect} index={i} />
        </div>;
      })}
    </div>
  </>;
}
