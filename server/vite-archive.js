import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ArchiveHero from '../components/ArchiveHero.tsx';
import { bundledRows } from './catalog.js';
import { buildArchive } from './archive-index.js';
import { homepageHead, homeSnapshot } from './archive-html.js';

/** @returns {import('vite').Plugin} */
export function staticArchiveHome() {
  let index;
  return { name:'top2000-archive-home', transformIndexHtml: {
    order:'pre',
    async handler(html) {
      index ??= bundledRows().then(buildArchive);
      const snapshot = await index;
      const hero = renderToStaticMarkup(createElement(ArchiveHero, { featuredYear:snapshot.featured }));
      return html.replace('<!--archive-head-->', () => homepageHead())
        .replace('<!--archive-home-->', () => homeSnapshot(snapshot, hero));
    },
  }};
}
