import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      '@engine': resolve(import.meta.dirname, 'src/engine'),
    },
  },
  test: {
    environment: 'node',
    maxWorkers: Math.min(3, availableParallelism()),
    ...(process.env['CI'] ? { testTimeout: 30_000, hookTimeout: 45_000 } : {}),
    include: ['tests/**/*.{test,spec}.{ts,tsx,mjs}'],
    allowOnly: false,
    coverage: {
      provider: 'v8',
      include: [
        'src/{camera,capture,gameplay,navigation,simulation}/**/*.ts',
        'src/config/{airspace,camera-profiles,fleet.catalog,flight-envelope,flight-profiles,units}.ts',
        'src/app/airspace/*.ts',
        'src/ui/flight-instruments.ts',
        'src/app/{flight-actors,preload-aircraft}.ts',
        'src/audio/listener-mix.ts',
        'src/atmosphere/wing-lights.ts',
        'src/i18n/*.ts',
        'src/platform/{storage/**,records}.ts',
        'src/aircraft/{airframe-cache,aircraft-rig,model-library,contact-view,fleet,registry,texture-loader,finish,lettering,riders,plugin-modules}.ts',
        'src/plugins/**/*.ts',
        'src/riders/**/*.ts',
        'src/engine/core/{asset-url,disposable,flight-quality,math}.ts',
        'src/world/streaming/{capture-coverage,dem-stitcher,surface-tiles,tile-layout,tile-scheduler}.ts',
        'src/world/city/city-tiles.ts',
      ],
      exclude: ['src/navigation/*.catalog.ts'],
      reporter: ['text', 'json-summary'],
      thresholds: {
        lines: 90,
        statements: 85,
        functions: 85,
        branches: 75,
      },
    },
  },
});
