import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { expect, it, onTestFinished, vi } from 'vitest';
import { copyInstallers, homePage } from '../scripts/build-website.mjs';
import { assemble } from '../scripts/release-assets.mjs';
import { desktopFiles, readManifest } from '../scripts/release-manifest.mjs';
import { flightCode } from '../src/navigation/flight-code';
import { parseFlyby } from '../src/navigation/flyby-link';

const template = readFileSync('website/index.html', 'utf8');
const base = 'https://tailfin.felixpy.com/';
const releases = 'https://github.com/felixpy/tailfin/releases/';

function website(manifest, changelog, local) {
  const release = manifest ? readManifest(manifest) : undefined;
  return new JSDOM(homePage(template, { release, changelog, local }), { url: base });
}

it('shows the whole gallery, fleet and installers when index.html is opened directly', () => {
  const url = pathToFileURL('website/index.html');
  const { document } = new JSDOM(template, { url: url.href }).window;
  expect(document.querySelectorAll('#gallery .photos a img')).toHaveLength(6);
  expect(document.querySelectorAll('#sky-parks .photos a img')).toHaveLength(4);
  expect(document.querySelectorAll('#fleet figure img')).toHaveLength(5);
  expect(document.querySelector('#fleet :checked + label + figure img').src).toBeTruthy();
  const assets = document.querySelectorAll(
    'img[src], source[srcset], video[data-src], .photos a, link[rel="icon"], link[rel="stylesheet"], script[src]',
  );
  for (const element of assets) {
    const paths = [
      element.src || element.href || element.dataset.src,
      ...(element.srcset?.split(',').map((item) => item.trim().split(' ')[0]) ?? []),
    ];
    for (const path of paths.filter(Boolean)) {
      const file = new URL(path, url);
      expect(file.href.startsWith(new URL('.', url).href), file.href).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(0);
    }
  }
  for (const [key, file] of Object.entries(desktopFiles)) {
    const shortcut = document.querySelector(`.shortcuts [data-platform="${key}"]`);
    const download = document.querySelector(`.platforms [download="${file}"]`);
    expect(shortcut.download).toBe(file);
    expect(shortcut.href).toBe(releases + 'latest/download/' + file);
    expect(download.href).toBe(shortcut.href);
  }
});

it('keeps initial resources local and every gallery flight importable with the intended aircraft', () => {
  const { document } = website().window;
  const resources = [...document.querySelectorAll('[src],link[href],[srcset]')]
    .flatMap((node) => [
      node.src || node.href,
      ...(node.srcset?.split(',').map((item) => item.trim().split(' ')[0]) ?? []),
    ])
    .filter(Boolean);
  for (const path of resources) {
    expect(new URL(path, base).href.startsWith(base)).toBe(true);
  }
  expect(document.querySelector('iframe,canvas,audio')).toBeNull();
  const video = document.querySelector('video');
  expect(video.hasAttribute('src')).toBe(false);
  expect(video.querySelector('source')).toBeNull();
  expect(video.preload).toBe('none');
  expect(video.defaultMuted && video.loop && video.playsInline).toBe(true);
  expect(video.dataset.src).toBe('./flight.mp4');
  expect(statSync('website/' + video.dataset.src).size).toBeLessThan(2_000_000);
  const photos = [...document.querySelectorAll('.photos a')];
  expect(photos).toHaveLength(10);
  const frames = photos.map((photo) => {
    const parsed = parseFlyby(photo.dataset.flight);
    expect(parsed?.kind, photo.dataset.place).toBe('view');
    expect(flightCode(parsed)).toBe(photo.dataset.flight);
    expect(photo.href).toBe(new URL(photo.pathname, base).href);
    expect(photo.pathname).toMatch(/^\/photos\/[a-z-]+\.webp$/);
    expect(statSync('website/' + photo.getAttribute('href')).size).toBeGreaterThan(0);
    expect(
      statSync('website/' + photo.querySelector('img').getAttribute('src')).size,
    ).toBeGreaterThan(0);
    return parsed.frame;
  });
  expect(new Set(frames.map((frame) => frame.aircraft))).toEqual(
    new Set([
      'a350-1000',
      'an-225',
      'c-17',
      'sr22t',
      'vesper',
      'corona',
      'sky-gate',
      'nadir',
      'selene',
    ]),
  );
  expect(frames.find((frame) => frame.aircraft === 'an-225')).toMatchObject({
    livery: 'bourget',
    shotId: 4,
  });
  expect(frames.find((frame) => frame.aircraft === 'vesper')).toMatchObject({
    livery: 'cinder',
    rider: 'pilot',
    shotId: 2,
  });
  expect(new Set(photos.map((photo) => photo.dataset.place)).size).toBe(photos.length);
});

it('shares the same public cover on Open Graph and X without loading it on the page', () => {
  const { document } = website().window;
  const og = (key) => document.querySelector(`meta[property="og:${key}"]`).content;
  const twitter = (key) => document.querySelector(`meta[name="twitter:${key}"]`).content;
  expect(document.querySelector('link[rel="canonical"]').href).toBe(base);
  expect(og('url')).toBe(base);
  expect(og('type')).toBe('website');
  expect(og('title')).toBe(document.title);
  expect(og('image')).toBe(base + 'photos/tailfin.jpg');
  expect(og('image:type')).toBe('image/jpeg');
  expect([og('image:width'), og('image:height')]).toEqual(['1200', '630']);
  expect(og('image:alt')).toBeTruthy();
  expect(twitter('card')).toBe('summary_large_image');
  expect(twitter('image')).toBe(og('image'));
  expect(twitter('image:alt')).toBe(og('image:alt'));
  expect(statSync('website/photos/tailfin.jpg').size).toBeGreaterThan(0);
  expect([...document.images].map((image) => image.src)).not.toContain(og('image'));
});

it('derives all download links from one published manifest, independent of the checkout version', () => {
  const directory = mkdtempSync(join(tmpdir(), 'tailfin-site-'));
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, 'latest.json');
  const platforms = Object.fromEntries(
    Object.entries(desktopFiles).map(([key, file]) => [
      key,
      { file, size: 27_100_000, sha256: 'a'.repeat(64) },
    ]),
  );
  writeFileSync(path, JSON.stringify({ version: '1.2.3', platforms }));
  const notes = [
    '## Unreleased',
    '### Highlights',
    '- Future flight',
    '## 1.2.3',
    '### Highlights',
    '- Take a <new> flight & land.',
    '## 1.2.2',
    '### Highlights',
    '- Older flight',
  ].join('\n');
  const { document } = website(path, notes).window;
  expect(document.querySelector('.edition').textContent).toContain('v1.2.3');
  expect(document.querySelector('.news ul').textContent).toBe('Take a <new> flight & land.');
  expect(document.querySelector('.news new')).toBeNull();
  expect(document.querySelector('.shortcuts a:last-child').href).toBe(
    'https://github.com/felixpy/tailfin/archive/refs/tags/v1.2.3.zip',
  );
  function urls(page) {
    return [...page.querySelectorAll('.platforms a')].map((a) => a.href).toSorted();
  }
  const files = Object.values(desktopFiles).toSorted();
  expect(urls(document)).toEqual(files.map((file) => releases + 'download/v1.2.3/' + file));
  expect(
    [...document.querySelectorAll('.shortcuts [download]')].map((link) => link.href).toSorted(),
  ).toEqual(urls(document));
  expect(urls(website().window.document)).toEqual(
    files.map((file) => releases + 'latest/download/' + file),
  );
  expect(document.querySelector('.platforms small').textContent).toContain('27.1 MB');
  writeFileSync(path, JSON.stringify({ version: '1.2.3-beta.2', platforms }));
  expect(() => website(path)).toThrow(/stable/);
});

it('previews the three exact local installers without sending a visitor to GitHub', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tailfin-installers-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  for (const name of Object.values(desktopFiles)) writeFileSync(join(folder, name), name);
  await assemble(folder, '1.2.3', 'A local preview');
  const path = join(folder, 'latest.json');
  const release = readManifest(path);
  const { document } = website(path, '', true).window;
  await copyInstallers(folder, folder, release);
  const links = document.querySelectorAll('.platforms a');
  expect(links).toHaveLength(3);
  for (const link of links) {
    expect(link.href).toBe(base + 'downloads/' + link.download);
    expect(readFileSync(join(folder, 'downloads', link.download), 'utf8')).toBe(link.download);
  }
  writeFileSync(
    join(folder, desktopFiles['windows-amd64']),
    'x'.repeat(desktopFiles['windows-amd64'].length),
  );
  await expect(copyInstallers(folder, folder, release)).rejects.toThrow(/Mismatched/);
});

it('keeps the fleet, release notes, installation and FAQ reachable on the page', () => {
  const { document } = website().window;
  expect([...document.querySelectorAll('main h2')].map((h) => h.textContent)).toEqual([
    'Sky parks and orbit',
    'Explore the world',
    'Meet your fleet',
    'Capture the moment',
    'What’s new',
    'System requirements',
    'FAQ',
  ]);
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    expect(document.querySelector(link.hash), link.hash).not.toBeNull();
  }
  expect(document.querySelectorAll('#faq details summary').length).toBeGreaterThanOrEqual(5);
  const fleet = document.querySelectorAll('#fleet label');
  expect(fleet).toHaveLength(5);
  const cover = document.querySelector('#fleet :checked + label + figure img');
  expect(cover.srcset).toBeTruthy();
  expect(cover.alt).toBeTruthy();
  expect(cover.src).not.toBe(
    document.querySelector('.photos [data-flight*="aircraft=vesper"]').href,
  );
  for (const image of document.querySelectorAll('#fleet img[srcset]')) {
    const sources = image.srcset.split(',').map((item) => item.trim().split(' ')[0]);
    expect(sources).toContain(image.getAttribute('src'));
    for (const path of sources) expect(statSync('website/' + path).size).toBeGreaterThan(0);
  }
  for (const label of fleet) {
    label.click();
    expect(document.querySelector('#fleet :checked')).toBe(label.control);
    expect(
      document.getElementById(label.control.getAttribute('aria-describedby')).textContent,
    ).toBeTruthy();
  }
});

function openGallery(url) {
  const { window } = new JSDOM(template, { url, runScripts: 'outside-only' });
  onTestFinished(() => window.close());
  const { document } = window;
  const dialog = document.querySelector('#photograph');
  dialog.showModal = () => {
    dialog.open = true;
  };
  window.eval(readFileSync('website/site.js', 'utf8'));
  return { window, document, dialog };
}

it('keeps section links separate from shared photographs', () => {
  const { dialog } = openGallery(base + '#sky-parks');
  expect(dialog.open).toBe(false);
});

it.each([
  ['wingsuit', 'corona', 9540],
  ['pool', 'sky-gate', 8970],
  ['promenade', 'nadir', 9640],
  ['moonwake', 'selene', 380000],
])('opens the shared %s scene with its own ship and altitude', (id, aircraft, altM) => {
  const { document, dialog } = openGallery(base + '#' + id);
  const photo = document.getElementById(id);
  expect(dialog.open).toBe(true);
  expect(document.querySelector('#still').src).toBe(photo.href);
  expect(document.querySelector('#place').textContent).toBe(photo.dataset.place);
  expect(parseFlyby(dialog.querySelector('input').value)).toMatchObject({
    kind: 'view',
    frame: { aircraft, altM },
  });
});

it.each(['README.md', 'README.zh-CN.md'])(
  'keeps the scene links in %s usable on the website',
  (path) => {
    const { document } = website().window;
    const guide = JSDOM.fragment(readFileSync(path, 'utf8'));
    const previews = guide.querySelectorAll('img[src^="website/photos/"]');
    expect(previews.length).toBeGreaterThan(0);
    for (const image of previews) {
      const url = new URL(image.closest('a').href);
      expect(url.origin + url.pathname).toBe(base);
      const photo = document.getElementById(url.hash.slice(1));
      expect(photo?.dataset.flight, url.href).toBeTruthy();
      expect(image.getAttribute('src')).toBe(
        'website' + new URL(photo.querySelector('img').src).pathname,
      );
    }
  },
);

it('opens a photo, wraps with the keyboard and copies only the selected flight, even without clipboard access', async () => {
  const { window, document, dialog } = openGallery(pathToFileURL('website/index.html').href);
  const writeText = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('denied'));
  window.navigator.clipboard = { writeText };
  const photos = [...document.querySelectorAll('.photos a')];
  photos[0].click();
  expect(dialog.open).toBe(true);
  dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft' }));
  expect(document.querySelector('#still').src).toBe(photos.at(-1).href);
  document.querySelector('#copy').click();
  await vi.waitFor(() =>
    expect(document.querySelector('#feedback').textContent).toContain('Copied'),
  );
  expect(writeText).toHaveBeenCalledWith(photos.at(-1).dataset.flight);
  document.querySelector('#next').click();
  document.querySelector('#copy').click();
  const field = dialog.querySelector('input');
  await vi.waitFor(() => expect(field.hidden).toBe(false));
  expect(field.value).toBe(photos[0].dataset.flight);
  document.querySelector('#previous').click();
  expect(field.hidden).toBe(true);
});
