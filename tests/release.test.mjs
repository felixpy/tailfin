import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { assemble, releaseNotes } from '../scripts/release-assets.mjs';
import {
  assertVersion,
  desktopFiles,
  extractNotes,
  readManifest,
} from '../scripts/release-manifest.mjs';
import { websiteManifest } from '../scripts/release-website.mjs';

function folder({ onTestFinished }) {
  const root = mkdtempSync(join(tmpdir(), 'tailfin-release-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const changelog = [
  '# Changelog',
  '## Unreleased',
  '- Do not publish this.',
  '## 0.2.0',
  '### Flight',
  '- Fly over the Alps.',
  '## 0.1.0',
  '- First flight.',
].join('\r\n');

it('binds the exact tag to the package and latest reviewed section', () => {
  expect(releaseNotes('v0.2.0', '0.2.0', changelog)).toBe('### Flight\n- Fly over the Alps.');
  expect(extractNotes(changelog, '0.1.0')).toBe('- First flight.');
  expect(() => releaseNotes('v0.3.0', '0.2.0', changelog)).toThrow(/Tag/);
  expect(() => releaseNotes('v0.1.0', '0.1.0', changelog)).toThrow(/newest/);
  expect(() => releaseNotes('v0.3.0', '0.3.0', changelog)).toThrow(/section/);
  expect(() => extractNotes(changelog.repeat(2), '0.2.0')).toThrow(/section/);
  expect(() => extractNotes('## 0.2.0\n### Flight\n', '0.2.0')).toThrow(/section/);
  expect(() => extractNotes('## 0.2.0\n<!-- commits:start -->', '0.2.0')).toThrow(/markers/);
});

it.each([
  '01.0.0',
  '0.2',
  'v1.0.0',
  '1.2.3-beta.0',
  '1.2.3-beta.01',
  '0.2.0-rc',
  '1.2.3+patch',
  '1.2.3\n#',
  '1.2.9007199254740992',
  null,
])('rejects malformed versions (%j)', (version) => {
  expect(() => assertVersion(version)).toThrow(/version/);
});

async function bundle(root, version = '0.2.0') {
  for (const file of Object.values(desktopFiles)) writeFileSync(join(root, file), file);
  await assemble(root, version, '- Ready.');
}

it('generates a stable manifest with the size and SHA-256 of the exact uploaded bytes', async (context) => {
  const root = folder(context);
  await bundle(root);
  expect(readFileSync(join(root, 'notes.md'), 'utf8')).toBe('- Ready.\n');
  const manifest = readManifest(join(root, 'latest.json'));
  expect(manifest.version).toBe('0.2.0');
  const checksums = readFileSync(join(root, 'checksums.txt'), 'utf8').trim().split('\n');
  expect(checksums).toHaveLength(4);
  for (const [platform, file] of Object.entries(desktopFiles)) {
    const sha256 = createHash('sha256').update(file).digest('hex');
    expect(manifest.platforms[platform]).toEqual({ file, sha256, size: file.length });
    expect(checksums).toContain(sha256 + '  ' + file);
  }
  expect(existsSync(join(root, 'beta.json'))).toBe(false);
});

it('keeps beta installers out of the stable website', async (context) => {
  const root = folder(context);
  await bundle(root, '0.2.0-beta.1');
  expect(existsSync(join(root, 'latest.json'))).toBe(false);
  expect(() => readManifest(join(root, 'beta.json'))).toThrow(/stable/);
});

it('does not emit a manifest for a missing or empty build', async (context) => {
  const root = folder(context);
  await expect(assemble(root, '0.2.0', '- Ready.')).rejects.toThrow(/ENOENT/);
  writeFileSync(join(root, desktopFiles['windows-amd64']), '');
  await expect(assemble(root, '0.2.0', '- Ready.')).rejects.toThrow(/Empty/);
  expect(existsSync(join(root, 'latest.json'))).toBe(false);
});

it('rejects release metadata with invalid filenames, byte sizes, or digests', async (context) => {
  const root = folder(context);
  await bundle(root);
  const path = join(root, 'latest.json');
  const manifest = readManifest(path);
  const item = manifest.platforms['darwin-arm64'];
  for (const patch of [
    { file: '../fake.dmg' },
    { size: -1 },
    { size: 1.25 },
    { sha256: 'wrong' },
  ]) {
    manifest.platforms['darwin-arm64'] = { ...item, ...patch };
    writeFileSync(path, JSON.stringify(manifest));
    expect(() => readManifest(path)).toThrow(/darwin-arm64/);
  }
});

const api = { repository: 'felixpy/tailfin', token: 'test' };

it('skips deployment only when GitHub has no published release', async (context) => {
  const root = folder(context);
  function resolve(status) {
    return websiteManifest(root, { ...api, request: async () => new Response(null, { status }) });
  }
  expect(await resolve(404)).toBeUndefined();
  await expect(resolve(403)).rejects.toThrow(/403/);
  await expect(resolve(500)).rejects.toThrow(/500/);
});

it('does not deploy an empty site while a new release is propagating', async (context) => {
  const pauses = [];
  const request = async () => new Response(null, { status: 404 });
  await expect(
    websiteManifest(folder(context), {
      ...api,
      request,
      publishedTag: 'v0.2.0',
      pause: async (value) => pauses.push(value),
    }),
  ).rejects.toThrow(/publication/);
  expect(pauses).toHaveLength(2);
});

it('validates stable tag, attached assets and digests before offering downloads', async (context) => {
  const root = folder(context);
  await bundle(root);
  const path = join(root, 'latest.json');
  const manifest = readManifest(path);
  const data = readFileSync(path);
  const metadata = {
    id: 7,
    name: 'latest.json',
    size: data.length,
    state: 'uploaded',
    digest: 'sha256:' + createHash('sha256').update(data).digest('hex'),
  };
  const release = {
    tag_name: 'v0.2.0',
    draft: false,
    prerelease: false,
    assets: [
      ...Object.values(manifest.platforms).map(({ file, size, sha256 }) => ({
        name: file,
        size,
        state: 'uploaded',
        digest: 'sha256:' + sha256,
      })),
      metadata,
    ],
  };
  function resolve() {
    return websiteManifest(root, {
      ...api,
      request: async (url) => {
        if (url.endsWith('/releases/latest')) return Response.json(release);
        if (url.endsWith('/releases/assets/7')) return new Response(data);
        throw new Error('Unexpected URL ' + url);
      },
    });
  }
  expect(await resolve()).toBe(path);
  metadata.size++;
  await expect(resolve()).rejects.toThrow(/latest.json/);
  metadata.size--;
  release.prerelease = true;
  await expect(resolve()).rejects.toThrow(/published/);
  release.prerelease = false;
  release.tag_name = 'v1.0.0';
  await expect(resolve()).rejects.toThrow(/disagree/);
  release.tag_name = 'v0.2.0';
  release.assets[0].digest = 'sha256:wrong';
  await expect(resolve()).rejects.toThrow(/mismatched/);
  release.assets.shift();
  await expect(resolve()).rejects.toThrow(/mismatched/);
});
