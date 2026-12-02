export function coverThumbnail(url, size) {
  if (!/^https:\/\/[\w-]+\.mzstatic\.com\/image\/thumb\//i.test(url)) return url;
  return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)(?=[?#]|$)/i, '/' + size + 'x' + size + 'bb.$1');
}

export function newsThumbnail(url, wide = false) {
  if (!/^https:\/\/cms-assets\.nporadio\.nl\/npoRadio2\/_articleHeaderL\//i.test(url)) return url;
  return url.replace('/_articleHeaderL/', wide ? '/_articleHeaderS/' : '/_articleThumbnailL/');
}
