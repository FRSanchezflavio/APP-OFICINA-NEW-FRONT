import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const configDir = path.dirname(fileURLToPath(import.meta.url));

// Use current working directory when running from mapped network drives (e.g. Z:)
// so Vite keeps drive-letter paths instead of UNC-like resolved ids.
const projectRoot = path.resolve(process.cwd());
const fallbackRoot = path.resolve(configDir);
const resolvedRoot = projectRoot || fallbackRoot;

const localCacheBase = process.env.LOCALAPPDATA || os.tmpdir();
const viteCacheDir = path.join(localCacheBase, 'estadistica-vite-cache');

const fsAllow = [
  resolvedRoot,
  path.resolve(resolvedRoot, '..'),
  fallbackRoot,
  path.resolve(fallbackRoot, '..')
];

export default defineConfig({
  base: './',
  root: resolvedRoot,
  cacheDir: viteCacheDir,
  plugins: [tailwindcss(), react()],
  resolve: {
    preserveSymlinks: true
  },
  server: {
    watch: {
      // Network shares are more stable with polling enabled.
      usePolling: true,
      interval: 700
    },
    fs: {
      // Allow project root and parent regardless of execution location.
      allow: fsAllow,
      strict: false
    },
    // Proxy para desarrollo local: redirige /api al servidor real
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        ws: true
      }
    }
  }
});

