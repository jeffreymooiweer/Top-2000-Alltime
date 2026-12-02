import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { chartEntry, inlineHomeStyles, staticArchiveHome } from './server/vite-archive.js';
import { staticMediaPages } from './server/vite-media.js';
import { localApi } from './server/vite-api.js';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  base: '/', // Changed for custom domain top2000allertijden.nl
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [react(), staticArchiveHome(), inlineHomeStyles(), chartEntry(), staticMediaPages(), localApi({ ...loadEnv(mode, process.cwd(), ''), ...process.env })],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    target: 'esnext',
    minify: 'esbuild',
    cssMinify: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'recharts'],
  },
}));
