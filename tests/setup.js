// Keep fixtures in the SDK's in-memory cache, including on Vercel build workers.
process.env.RUNTIME_CACHE_DISABLE_BUILD_CACHE = 'true';
