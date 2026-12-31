#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { assertVersion, desktopFiles } from './release-manifest.mjs';
import { packageMac } from './desktop/macos.mjs';
import { desktopNotices } from './desktop/notices.mjs';

const root = resolve(import.meta.dirname, '..');
const icon = join(root, 'website/icon.png');
const usage =
  'node scripts/build-desktop.mjs [' + Object.keys(desktopFiles).join('|') + '] [--app-only]';
const env = { ...process.env, GOWORK: 'off', CGO_ENABLED: '0' };

export function buildOptions(args, platform = process.platform, arch = process.arch) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { 'app-only': { type: 'boolean', default: false } },
  });
  const native =
    (platform === 'win32' ? 'windows' : platform) + '-' + (arch === 'x64' ? 'amd64' : arch);
  const target = positionals[0] ?? native;
  assert(positionals.length <= 1 && Object.hasOwn(desktopFiles, target), usage);
  const [os, cpu] = target.split('-');
  if (os === 'darwin') assert(platform === 'darwin', 'Building a macOS app requires a macOS host');
  else assert(!values['app-only'], '--app-only requires a macOS target');
  return { os, cpu, file: desktopFiles[target], appOnly: values['app-only'] };
}

export async function stageLauncher(repo, stage, notices) {
  await mkdir(stage);
  const launcher = join(repo, 'desktop');
  for (const entry of await readdir(launcher, { withFileTypes: true })) {
    const { name } = entry;
    if (name.endsWith('_test.go') || !/^(?:go\.(?:mod|sum)|[^.].*\.go)$/.test(name)) continue;
    assert(entry.isFile(), 'Invalid Go source ' + name);
    await cp(join(launcher, name), join(stage, name));
  }

  const dist = join(repo, 'dist');
  const bundle = join(stage, 'dist');
  assert(
    lstatSync(join(dist, 'index.html'), { throwIfNoEntry: false })?.isFile(),
    'Missing dist/index.html. Run pnpm build first.',
  );
  await cp(dist, bundle, {
    recursive: true,
    async filter(path) {
      const name = basename(path);
      if (name.startsWith('.')) return false;
      const stat = await lstat(path);
      if (stat.isDirectory()) return true;
      assert(
        stat.isFile() &&
          /\.(?:html|svg|js|css|wasm|glb|bin|webp|jpg|png|mp3|txt|woff2)$/.test(name),
        'Unexpected desktop asset ' + path,
      );
      return true;
    },
  });
  await writeFile(join(bundle, 'licenses.txt'), notices, { flag: 'wx' });
}

function windowsResources(stage, file, version) {
  execFileSync(
    'go',
    [
      'tool',
      'go-winres',
      'simply',
      '--arch',
      'amd64',
      '--out',
      join(stage, 'rsrc'),
      '--icon',
      icon,
      '--manifest',
      'gui',
      '--product-name',
      'Tailfin',
      '--file-description',
      'Tailfin',
      '--original-filename',
      file,
      '--product-version',
      version,
      '--file-version',
      version,
    ],
    { cwd: join(root, 'desktop/packaging'), env, stdio: 'inherit' },
  );
}

async function build({ os, cpu, file, appOnly }) {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const version = assertVersion(pkg.version);
  const goRoot = execFileSync('go', ['env', 'GOROOT'], { env, encoding: 'utf8' }).trim();
  const out = join(root, '.local/desktop');
  await mkdir(out, { recursive: true });
  const work = await mkdtemp(join(out, '.staging-'));
  const stage = join(work, 'code');
  try {
    await stageLauncher(root, stage, await desktopNotices(root, goRoot));
    const compile = (destination) => {
      const flags = '-s -w -X main.version=' + version + (os === 'windows' ? ' -H=windowsgui' : '');
      execFileSync(
        'go',
        [
          'build',
          '-mod=readonly',
          '-tags=bundled',
          '-trimpath',
          '-buildvcs=false',
          '-ldflags',
          flags,
          '-o',
          destination,
          '.',
        ],
        { cwd: stage, env: { ...env, GOOS: os, GOARCH: cpu }, stdio: 'inherit' },
      );
    };
    let result;
    if (os === 'windows') {
      windowsResources(stage, file, version);
      result = join(work, file);
      compile(result);
    } else {
      result = await packageMac({ work, icon, file, version, compile, appOnly });
    }
    const output = join(out, basename(result));
    if (appOnly) await rm(output, { recursive: true, force: true });
    await rename(result, output);
    console.log('Tailfin ' + version + ' → ' + relative(root, output));
  } finally {
    await rm(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--help')) console.log(usage);
  else await build(buildOptions(process.argv.slice(2)));
}
