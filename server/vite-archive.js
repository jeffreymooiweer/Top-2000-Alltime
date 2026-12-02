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
  const mobileLogo = 'data:image/avif;base64,' + readFileSync(new URL('../assets/top2000-home.avif', import.meta.url)).toString('base64');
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
        const hero = renderToStaticMarkup(createElement(ArchiveHero, { featuredYear: snapshot.featured, decoration, mobileLogo }));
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

/** @returns {import('vite').Plugin} */
export function inlineHomeStyles() {
  const archiveCss = readFileSync(new URL('../public/archief.css', import.meta.url), 'utf8');
  return {
    name: 'top2000-inline-home-styles',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return html;
        return html.replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g, tag => {
          const href = /\bhref="([^"]+)"/.exec(tag)?.[1];
          if (!href) return tag;
          if (href === '/archief.css') return '<style>' + archiveCss + '</style>';
          const asset = bundle[href.replace(/^\//, '')];
          return asset?.type === 'asset' && typeof asset.source === 'string'
            ? '<style>' + asset.source + '</style>'
            : tag;
        });
      },
    },
  };
}
