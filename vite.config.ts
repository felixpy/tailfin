import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };
import { releaseHighlights } from './src/platform/release.ts';

const changelog = readFileSync(resolve(import.meta.dirname, 'CHANGELOG.md'), 'utf8');
const revision = spawnSync('git', ['rev-parse', '--short=7', 'HEAD'], {
  cwd: import.meta.dirname,
  encoding: 'utf8',
}).stdout?.trim();

export default defineConfig({
  define: {
    'import.meta.env.TAILFIN_BUILD': JSON.stringify({
      version: pkg.version,
      revision,
      highlights: releaseHighlights(changelog, pkg.version),
      upcoming: releaseHighlights(changelog, 'Unreleased'),
    }),
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      '@engine': resolve(import.meta.dirname, 'src/engine'),
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /preload-helper|[\\/]node_modules[\\/](react|react-dom|scheduler|@ui-sdk)[\\/]/,
              priority: 50,
            },
            { name: 'vendor-three', test: /[\\/]node_modules[\\/]three[\\/]/, priority: 30 },
          ],
        },
      },
    },
  },
});
