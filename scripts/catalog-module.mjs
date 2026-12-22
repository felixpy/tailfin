import { join, resolve } from 'node:path';
import { runnerImport } from 'vite';

/** Vite's runner skips vite.config.ts. Resolve SDK imports in the checkout being inspected. */
export function catalogModule(root, entry) {
  const src = resolve(root, 'src');
  const alias = { '@': src, '@engine': join(src, 'engine') };
  return runnerImport(join(src, entry), { root, resolve: { alias } });
}
