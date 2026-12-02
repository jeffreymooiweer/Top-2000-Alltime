import { bundledMedia } from './media-index.js';

export function staticMediaPages() {
  return {
    name: 'top2000-static-media',
    async generateBundle() {
      const { pages } = await bundledMedia();
      for (const [hash, source] of pages) this.emitFile({ type: 'asset', fileName: 'media/' + hash + '.json', source });
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = req.url?.match(/^\/media\/([a-f0-9]{20})\.json$/);
        if (!match) return next();
        try {
          const body = (await bundledMedia()).pages.get(match[1]);
          if (!body) return next();
          res.setHeader('Content-Type', 'application/json');
          res.end(body);
        } catch (error) { next(error); }
      });
    },
  };
}
