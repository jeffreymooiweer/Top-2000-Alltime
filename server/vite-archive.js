import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ArchiveHero from '../components/ArchiveHero.tsx';
import { bundledMedia } from './media-index.js';
import { songKey } from '../utils/itunesMatch.js';
import { bundledRows } from './catalog.js';
import { buildArchive } from './archive-index.js';
import { footer, homepageHead, homeSnapshot } from './archive-html.js';

/** @returns {import('vite').Plugin} */
export function staticArchiveHome() {
  const decoration = readFileSync(new URL('../public/Image/radio-header.svg', import.meta.url), 'utf8');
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
        index ??= Promise.all([bundledRows().then(buildArchive), bundledMedia()]);
        const [snapshot, media] = await index;
        const hero = renderToStaticMarkup(createElement(ArchiveHero, { decoration, mobileLogo }));
        return {
          html: html.replace('<!--archive-head-->', () => homepageHead())
            .replace('<!--archive-home-->', () => homeSnapshot(snapshot, hero, song => media.tracks[songKey(song.artist, song.title)]))
            .replace('<!--site-footer-->', () => footer()),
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

// The API serves chart HTML separately from Vite's homepage. Both mount the same application.
/** @returns {import('vite').Plugin} */
export function chartEntry() {
  return {
    name: 'top2000-chart-entry',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const entry = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry && file.name === 'index');
        const styles = entry && [...entry.viteMetadata.importedCss].map(path => bundle[path].source);
        if (!entry || !styles?.length) this.error('Missing chart entry or stylesheet');
        this.emitFile({ type: 'asset', fileName: 'chart-entry.js', source: 'import "/' + entry.fileName + '";\n' });
        this.emitFile({ type: 'asset', fileName: 'chart-ui.css', source: styles.join('\n') });
      },
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url === '/chart-ui.css') request.url = '/index.css?direct';
        if (request.url !== '/chart-entry.js') return next();
        response.setHeader('Content-Type', 'text/javascript');
        response.end(`import RefreshRuntime from '/@react-refresh';
          RefreshRuntime.injectIntoGlobalHook(window);
          window.$RefreshReg$ = () => {};
          window.$RefreshSig$ = () => type => type;
          window.__vite_plugin_react_preamble_installed__ = true;
          import('/index.tsx');`);
      });
    },
  };
}
