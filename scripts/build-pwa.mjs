import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('../dist/', import.meta.url);
const files = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else files.push('/' + path.slice(root.pathname.length));
  }
}
await walk(root.pathname);
const shell = [
  ...new Set([
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/tailfin.svg',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    ...files,
  ]),
];
const template = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
const output = template.replace(
  /const SHELL = \[[^\]]*\];/,
  `const SHELL = ${JSON.stringify(shell)};`,
);
await writeFile(new URL('sw.js', root), output);

const manifestPath = new URL('manifest.webmanifest', root);
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (process.env.PWA_START_URL) manifest.start_url = process.env.PWA_START_URL;
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`PWA shell: ${shell.length} files, start_url: ${manifest.start_url}`);
