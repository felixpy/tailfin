import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { desktopNotices } from '../scripts/desktop/notices.mjs';

const root = resolve(import.meta.dirname, '..');

async function fakeGoRoot(onTestFinished, license) {
  const dir = await mkdtemp(join(tmpdir(), 'tailfin-runtime-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'LICENSE'), license);
  return dir;
}

it('includes runtime licenses, bundled decoders and sound credits without build tools', async ({
  onTestFinished,
}) => {
  const goRoot = await fakeGoRoot(onTestFinished, 'Go runtime license fixture');
  const text = await desktopNotices(root, goRoot);
  const project = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  for (const name of [
    ...Object.keys(project.dependencies),
    'scheduler',
    '@mapbox/point-geometry',
  ]) {
    expect(text).toContain('## ' + name + '@');
  }
  expect(text.match(/^## pbf@/gm)).toHaveLength(1);
  expect(text).not.toContain('## typescript@');
  expect(text).toContain('Go runtime license fixture');
  expect(text).toContain('Arseny Kapoulkine');
  expect(text).toContain('Google Draco Team');
  expect(text).toContain('END OF TERMS AND CONDITIONS');
  expect(text).toContain('Earcut');
  expect(text).toContain('Alexander Holm');
  expect(text).toContain('https://github.com/felixpy/tailfin/blob/main/docs/recording.md');
  expect(text).not.toContain(root);
});

it('stops packaging if the Go runtime license is empty', async ({ onTestFinished }) => {
  const goRoot = await fakeGoRoot(onTestFinished, '  ');
  await expect(desktopNotices(root, goRoot)).rejects.toThrow('Empty notice');
});
