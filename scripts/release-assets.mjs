import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertVersion, desktopFiles, extractNotes } from './release-manifest.mjs';

export function releaseNotes(tag, version, changelog) {
  if (tag !== 'v' + assertVersion(version)) throw new Error('Tag does not match package.json');
  const notes = extractNotes(changelog, version);
  const headings = [...changelog.matchAll(/^##[ \t]+(.+)$/gm)].map((match) => match[1].trim());
  if (headings.find((heading) => heading !== 'Unreleased') !== version) {
    throw new Error('Version must be the newest entry in CHANGELOG.md');
  }
  return notes;
}

export async function describeAsset(directory, file) {
  const hash = createHash('sha256');
  let size = 0;
  for await (const buffer of createReadStream(join(directory, file))) {
    hash.update(buffer);
    size += buffer.length;
  }
  if (!size) throw new Error('Empty release asset ' + file);
  return { file, size, sha256: hash.digest('hex') };
}

export async function assemble(directory, version, notes) {
  const name = assertVersion(version).includes('-') ? 'beta.json' : 'latest.json';
  const platforms = {};
  for (const [platform, file] of Object.entries(desktopFiles)) {
    platforms[platform] = await describeAsset(directory, file);
  }

  const manifest = JSON.stringify({ version, platforms }, null, 2) + '\n';
  const checks = Object.values(platforms).map(({ sha256, file }) => sha256 + '  ' + file);
  checks.push(createHash('sha256').update(manifest).digest('hex') + '  ' + name);
  writeFileSync(join(directory, name), manifest);
  writeFileSync(join(directory, 'checksums.txt'), checks.join('\n') + '\n');
  writeFileSync(join(directory, 'notes.md'), notes + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, directory] = process.argv.slice(2);
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const notes = releaseNotes(tag, version, readFileSync('CHANGELOG.md', 'utf8'));
  if (directory) await assemble(directory, version, notes);
}
