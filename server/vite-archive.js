import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ArchiveHero from '../components/ArchiveHero.tsx';
import { bundledRows } from './catalog.js';
import { buildArchive } from './archive-index.js';
import { homepageHead, homeSnapshot } from './archive-html.js';

/** @returns {import('vite').Plugin} */
export function staticArchiveHome() {
  const decoration = readFileSync(new URL('../assets/radio-header.svg', import.meta.url), 'utf8');
  let index;
  let catalogUrl = '/api/data/catalog';
  return {
    name: 'top2000-archive-home',
    configResolved(config) {
      catalogUrl = (config.env.VITE_API_URL || '/api').replace(/\/+$/, '') + '/data/catalog';
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        index ??= bundledRows().then(buildArchive);
        const snapshot = await index;
        const hero = renderToStaticMarkup(createElement(ArchiveHero, { featuredYear: snapshot.featured, decoration }));
        return {
          html: html.replace('<!--archive-head-->', () => homepageHead())
            .replace('<!--archive-home-->', () => homeSnapshot(snapshot, hero)),
          tags: [{
            tag: 'link',
            injectTo: 'head',
            attrs: { rel: 'preload', as: 'fetch', href: catalogUrl, crossorigin: 'anonymous', media: '(scripting: enabled)', fetchpriority: 'low' },
          }],
        };
      },
    },
  };
}
