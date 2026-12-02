import { Readable } from 'node:stream';
import { isArchivePath, legacyTarget } from './archive.js';
import { handleRequest } from './api.js';

export function localApi(env) {
  function configure(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url, 'http://' + req.headers.host);
      if (!url.pathname.startsWith('/api/') && !isArchivePath(url.pathname) && !(url.pathname === '/' && legacyTarget(url.searchParams))) return next();
      try {
        const options = { method: req.method, headers: req.headers };
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          options.body = Readable.toWeb(req);
          options.duplex = 'half';
        }
        const request = new Request(url, options);
        const response = await handleRequest(request, env);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        if (response.body) Readable.fromWeb(response.body).pipe(res);
        else res.end();
      } catch (error) { next(error); }
    });
  }
  return { name: 'top2000-local-api', configureServer: configure, configurePreviewServer: configure };
}
