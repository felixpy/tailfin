import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { buildOptions, stageLauncher } from '../scripts/build-desktop.mjs';
import { infoPlist } from '../scripts/desktop/macos.mjs';

it('selects native targets, supports cross-compiling Windows and permits a standalone Mac app', () => {
  expect(buildOptions([], 'win32', 'x64')).toEqual({
    os: 'windows',
    cpu: 'amd64',
    file: 'Tailfin-Windows-x64.exe',
    appOnly: false,
  });
  expect(buildOptions([], 'darwin', 'arm64').file).toBe('Tailfin-macOS-arm64.dmg');
  expect(buildOptions(['windows-amd64'], 'linux').os).toBe('windows');
  expect(buildOptions(['darwin-amd64', '--app-only'], 'darwin')).toMatchObject({
    cpu: 'amd64',
    appOnly: true,
  });
});

it('rejects unknown targets and unsupported hosts before running external commands', () => {
  for (const args of [['../dist'], ['constructor'], ['windows-amd64', 'darwin-amd64']]) {
    expect(() => buildOptions(args, 'darwin')).toThrow('node scripts/build-desktop.mjs');
  }
  expect(() => buildOptions([], 'linux', 'x64')).toThrow('node scripts/build-desktop.mjs');
  expect(() => buildOptions(['darwin-arm64'], 'linux')).toThrow('macOS host');
  expect(() => buildOptions(['windows-amd64', '--app-only'])).toThrow('macOS target');
});

it('writes a numeric Mac marketing version and a distinct build number for betas', async () => {
  const stable = await infoPlist('0.2.1');
  const beta = await infoPlist('0.2.1-beta.4');
  expect(stable).toMatch(/CFBundleVersion<\/key>\s*<string>0\.2\.1<\/string>/);
  expect(beta).toMatch(/CFBundleVersion<\/key>\s*<string>0\.2\.1b4<\/string>/);
  expect(beta).toMatch(/CFBundleShortVersionString<\/key>\s*<string>0\.2\.1<\/string>/);
  await expect(infoPlist('0.2.1-beta.256')).rejects.toThrow('255');
  await expect(infoPlist('0.2.1</string>')).rejects.toThrow('release version');
});

async function fixture(onTestFinished) {
  const root = await mkdtemp(join(tmpdir(), 'tailfin desktop '));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'desktop'));
  await mkdir(join(root, 'dist/assets'), { recursive: true });
  return { root, stage: join(root, 'stage'), write: (file) => writeFile(join(root, file), file) };
}

it('isolates game assets, launcher sources and notices from development files', async ({
  onTestFinished,
}) => {
  const { root, stage, write } = await fixture(onTestFinished);
  for (const file of [
    'desktop/go.mod',
    'desktop/main.go',
    'desktop/browser_windows.go',
    'desktop/main_test.go',
    'desktop/old.syso',
    'dist/index.html',
    'dist/.env',
    'dist/.DS_Store',
    'dist/assets/bridge-light.bin',
    'dist/assets/plane.glb',
    'dist/assets/worker.js',
    'dist/assets/decoder.wasm',
  ])
    await write(file);
  await stageLauncher(root, stage, 'Third party notices');
  expect((await readdir(stage)).toSorted()).toEqual([
    'browser_windows.go',
    'dist',
    'go.mod',
    'main.go',
  ]);
  expect((await readdir(join(stage, 'dist'))).toSorted()).toEqual([
    'assets',
    'index.html',
    'licenses.txt',
  ]);
  expect((await readdir(join(stage, 'dist/assets'))).toSorted()).toEqual([
    'bridge-light.bin',
    'decoder.wasm',
    'plane.glb',
    'worker.js',
  ]);
  expect(await readFile(join(stage, 'dist/licenses.txt'), 'utf8')).toBe('Third party notices');
  expect(await readdir(join(root, 'dist'))).not.toContain('licenses.txt');
});

it('requires a production build and rejects links or source maps in shipped assets', async ({
  onTestFinished,
}) => {
  const { root, stage, write } = await fixture(onTestFinished);
  await expect(stageLauncher(root, stage, '')).rejects.toThrow('pnpm build');
  await write('dist/index.html');
  await write('dist/assets/worker.js.map');
  await expect(stageLauncher(root, stage + '2', '')).rejects.toThrow('Unexpected desktop asset');
  await rm(join(root, 'dist/assets/worker.js.map'));
  await symlink(join(root, 'desktop'), join(root, 'dist/assets/from-elsewhere'), 'junction');
  await expect(stageLauncher(root, stage + '3', '')).rejects.toThrow('Unexpected desktop asset');
});
