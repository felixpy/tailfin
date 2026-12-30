import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertVersion } from '../release-manifest.mjs';

const template = new URL('../../desktop/packaging/Info.plist', import.meta.url);

export async function infoPlist(version) {
  const [short, beta] = assertVersion(version).split('-beta.');
  return (await readFile(template, 'utf8'))
    .replace('{{shortVersion}}', short)
    .replace('{{buildVersion}}', beta ? short + 'b' + beta : short);
}

async function buildIcon(work, icon, dest) {
  const set = join(work, 'Tailfin.iconset');
  await mkdir(set);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const name = 'icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png';
      execFileSync('sips', ['-Z', String(size * scale), icon, '--out', join(set, name)]);
    }
  }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', dest]);
}

export async function packageMac({ work, icon, file, version, compile, appOnly }) {
  const folder = join(work, 'volume');
  const app = join(folder, 'Tailfin.app');
  const contents = join(app, 'Contents');
  const plist = join(contents, 'Info.plist');
  await mkdir(join(contents, 'MacOS'), { recursive: true });
  await mkdir(join(contents, 'Resources'));
  await writeFile(plist, await infoPlist(version));
  execFileSync('plutil', ['-lint', plist]);
  await buildIcon(work, icon, join(contents, 'Resources', 'Tailfin.icns'));
  const binary = join(contents, 'MacOS', 'Tailfin');
  compile(binary);
  execFileSync('codesign', ['--force', '--sign', '-', '--timestamp=none', app]);
  execFileSync('codesign', ['--verify', '--strict', app]);
  if (appOnly) return app;

  const image = join(work, file);
  const imageMiB = Math.ceil((await stat(binary)).size / 1024 ** 2) + 64;
  await symlink('/Applications', join(folder, 'Applications'));
  execFileSync(
    'hdiutil',
    [
      'create',
      '-volname',
      'Tailfin',
      '-srcfolder',
      folder,
      '-fs',
      'HFS+',
      '-size',
      imageMiB + 'm',
      '-format',
      'UDZO',
      image,
    ],
    { stdio: 'inherit' },
  );
  execFileSync('hdiutil', ['verify', image], { stdio: 'inherit' });
  return image;
}
