import assert from 'node:assert/strict';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { makeHomeTemplate, renderHome } from '../server/home.js';
import { buildArchive } from '../server/archive-index.js';
import { bundledRows } from '../server/catalog.js';
import { bundledMedia } from '../server/media-index.js';
import { songKey } from '../utils/itunesMatch.js';
import { siteOrigin } from '../utils/archivePaths.js';

// Keep Vite's exact CSS, preloads, hero and hashed entry scripts in the function bundle.
// Only the catalog-dependent markup is assembled on a CDN miss.
const html = await readFile('dist/index.html', 'utf8');
const template = makeHomeTemplate(html);
const index = buildArchive(await bundledRows());
const media = await bundledMedia();
const rendered = renderHome(template, index, song => media.tracks[songKey(song.artist, song.title)]);
assert.equal(rendered, html.replace(/<!--(?:home|hero|footer):(?:start|end)-->/g, ''));
assert.ok(rendered.includes('rel="canonical" href="' + siteOrigin + '/"'));
assert.match(rendered, /<script[^>]+src="\/assets\/[^"]+\.js"/);
assert.equal((rendered.match(/<h1\b/g) || []).length, 1);
await writeFile('server/data/home-shell.json.gz', gzipSync(JSON.stringify(template)));
// Do not leave a static index.html that could win over the root rewrite.
await unlink('dist/index.html');
console.log('Verified dynamic homepage and packaged Vite assets.');
