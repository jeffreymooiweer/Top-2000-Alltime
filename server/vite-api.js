import { Readable } from 'node:stream';
import { handleRequest } from './api.js';

export function localApi(env) {
  function configure(server) {
    server.middlewares.use(async (req, res, next) => {
      if (!/^\/api(?:\/|\?)/.test(req.url)) return next();
      try {
        const options = { method: req.method, headers: req.headers };
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          options.body = Readable.toWeb(req);
          options.duplex = 'half';
        }
        const request = new Request(new URL(req.url, 'http://' + req.headers.host), options);
        const response = await handleRequest(request, env);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        if (response.body) Readable.fromWeb(response.body).pipe(res);
        else res.end();
      } catch (error) { next(error); }
    });
  }
  return { name: 'top2000-local-api', configureServer: configure, configurePreviewServer: configure };
}
