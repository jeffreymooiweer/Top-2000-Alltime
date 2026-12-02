import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { bundledRows } from '../server/catalog.js';
import { catalogWithMedia } from '../server/media-index.js';
import { withArchivePaths } from '../utils/archivePaths.js';
import { packCatalog, unpackCatalog } from '../utils/compactCatalog.js';
import { coverThumbnail, newsThumbnail } from '../utils/imageSizes.js';

test('compact transfers preserve the full catalog, archived URLs and published media', async () => {
  const songs = await catalogWithMedia(await bundledRows());
  const packed = packCatalog(songs);
  const decoded = unpackCatalog(JSON.parse(JSON.stringify(packed)));
  assert.deepEqual(decoded.songs, withArchivePaths(songs));
  assert.deepEqual(decoded.years, Object.keys(songs[0].rankings).sort().reverse());
  assert.ok(gzipSync(JSON.stringify(packed)).length < gzipSync(JSON.stringify(songs)).length * 0.8);
});

test('a new edition, missing years, slug collisions and updated media survive transport', () => {
  const base = { artist: 'Example', releaseYear: 2000, totalScore: 2, allTimeRank: 1 };
  const songs = [
    { ...base, title: 'The Sign', id: 'a', rankings: { 2025: null, 2026: 2 }, mediaPage: 'updates' },
    { ...base, title: 'The Sign!', id: 'b', rankings: { 2025: 1 }, coverUrl: null, previewUrl: null },
  ];
  assert.deepEqual(unpackCatalog(packCatalog(songs)).songs, withArchivePaths(songs));
});

test('thumbnail sizing is limited to known providers and paths', () => {
  const npo = 'https://cms-assets.nporadio.nl/npoRadio2/_articleHeaderL/photo.png?v=5';
  assert.equal(newsThumbnail(npo), npo.replace('_articleHeaderL', '_articleThumbnailL'));
  assert.equal(newsThumbnail(npo, true), npo.replace('_articleHeaderL', '_articleHeaderS'));
  const cover = 'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a.jpg/600x600bb.jpg';
  assert.equal(coverThumbnail(cover, 160), cover.replace('600x600', '160x160'));
  for (const url of ['https://example.com/image.jpg', npo.replace('nl/', 'nl.example/'), cover.replace('com/', 'com.example/')]) {
    assert.equal(newsThumbnail(url), url);
    assert.equal(coverThumbnail(url, 160), url);
  }
});
