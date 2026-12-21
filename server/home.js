import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { footer, homeSnapshot } from './archive-html.js';

let template;

export function makeHomeTemplate(html) {
  const block = name => new RegExp('<!--' + name + ':start-->([\\s\\S]*?)<!--' + name + ':end-->');
  const hero = block('hero').exec(html)?.[1];
  if (!hero || !block('home').test(html) || !block('footer').test(html)) throw new Error('Missing homepage build slots');
  const shell = html.replace(block('home'), '<!--archive-home-->').replace(block('footer'), '<!--site-footer-->');
  return { shell, hero };
}

export function renderHome({ shell, hero }, index, mediaFor) {
  return shell.replace('<!--archive-home-->', () => homeSnapshot(index, hero, mediaFor))
    .replace('<!--site-footer-->', () => footer(index));
}

export async function publishedHome(index, mediaFor) {
  template ??= readFile(join(process.cwd(), 'server/data/home-shell.json.gz'))
    .then(bytes => JSON.parse(gunzipSync(bytes)))
    .catch(error => { template = undefined; throw error; });
  return renderHome(await template, index, mediaFor);
}
