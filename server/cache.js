import { createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';

const cache = getCache({
  namespace: 'top2000-alltime-v1',
  keyHashFunction: key => createHash('sha256').update(key).digest('hex'),
});

export async function readCache(key) {
  try {
    return await cache.get(key);
  } catch {
    return null;
  }
}

export async function writeCache(key, value, ttl) {
  try {
    await cache.set(key, value, { ttl, name: key.split(':')[0] });
    return true;
  } catch {
    console.warn('Runtime Cache write unavailable:', key.split(':')[0]);
    return false;
  }
}
