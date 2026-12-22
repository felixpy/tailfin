import { readFileSync } from 'node:fs';
import installers from '../src/platform/desktop-files.json' with { type: 'json' };

export const desktopFiles = Object.freeze(installers);

export function isVersion(version) {
  return (
    typeof version === 'string' &&
    /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-beta\.[1-9]\d*)?$/.test(version) &&
    version.split(/\.|-beta\./).every((part) => Number.isSafeInteger(Number(part)))
  );
}

export function assertVersion(version) {
  if (!isVersion(version)) {
    throw new Error('Expected a release version like 0.1.0 or 0.1.0-beta.1');
  }
  const [core, beta] = version.split('-beta.');
  if (Number(beta) > 255) throw new Error('macOS beta build numbers cannot exceed 255');
  if (core.split('.').some((part) => Number(part) > 65535)) {
    throw new Error('Windows version components cannot exceed 65535');
  }
  return version;
}

export function extractNotes(text, version) {
  const target = assertVersion(version);
  const sections = text
    .replaceAll('\r\n', '\n')
    .split(/^##[ \t]+/m)
    .slice(1);
  const matches = sections.filter((section) => section.split('\n', 1)[0].trim() === target);
  const notes = matches[0]?.split('\n').slice(1).join('\n').trim();
  if (notes?.includes('<!-- commits:')) throw new Error('Remove draft markers from the release');
  if (matches.length !== 1 || !notes || !/^[^#\s]/m.test(notes)) {
    throw new Error('Expected one non-empty CHANGELOG.md section for ' + target);
  }
  return notes;
}

export function readManifest(path) {
  const { version, platforms } = JSON.parse(readFileSync(path, 'utf8'));
  if (assertVersion(version).includes('-')) throw new Error('Expected a stable release');
  const assets = {};
  for (const [platform, filename] of Object.entries(desktopFiles)) {
    const { file, size, sha256 } = platforms?.[platform] ?? {};
    if (
      file !== filename ||
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      typeof sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(sha256)
    ) {
      throw new Error('Invalid release metadata for ' + platform);
    }
    assets[platform] = { file, size, sha256 };
  }
  return { version, platforms: assets };
}
