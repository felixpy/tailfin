import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { expect, it, onTestFinished, vi } from 'vitest';

const html = readFileSync('website/index.html', 'utf8');
const script = readFileSync('website/site.js', 'utf8');

function openSite({
  url = 'https://tailfin.felixpy.com/',
  platform,
  architecture,
  bitness = '64',
  wow64 = false,
  userAgent,
  mobile = false,
  saveData = false,
  desktop = true,
  reducedData = false,
  reducedMotion = false,
} = {}) {
  const { window } = new JSDOM(html, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  onTestFinished(() => window.close());
  const { document, navigator } = window;
  if (userAgent) Object.defineProperty(navigator, 'userAgent', { value: userAgent });
  navigator.userAgentData = {
    platform,
    mobile,
    getHighEntropyValues: async (keys) =>
      Object.fromEntries(keys.map((key) => [key, { architecture, bitness, wow64 }[key]])),
  };
  const chooser = document.querySelector('#choose');
  chooser.showModal = () => {
    chooser.open = true;
  };
  const video = document.querySelector('video');
  video.play = vi.fn(async () => video.dispatchEvent(new window.Event('playing')));
  video.pause = vi.fn();
  video.load = vi.fn();
  navigator.connection = Object.assign(new window.EventTarget(), { saveData });
  window.matchMedia = (query) =>
    Object.assign(new window.EventTarget(), {
      matches: query.includes('reduced-data')
        ? reducedData
        : (!query.includes('min-width') || desktop) &&
          (!query.includes('prefers-reduced-motion: no-preference') || !reducedMotion),
    });
  let visible;
  window.IntersectionObserver = class {
    constructor(callback) {
      visible = (isIntersecting) => callback([{ isIntersecting }]);
    }
    observe() {
      visible(true);
    }
  };
  window.eval(script);
  return { window, document, chooser, video, visible, primary: document.querySelector('.primary') };
}

it('loads Cloudflare Web Analytics once on the official download site', () => {
  const { document } = openSite();
  const scripts = document.querySelectorAll('script[data-cf-beacon]');
  expect(scripts).toHaveLength(1);
  expect(scripts[0].src).toBe('https://static.cloudflareinsights.com/beacon.min.js');
  expect(JSON.parse(scripts[0].dataset.cfBeacon).token).toMatch(/^[a-f0-9]{32}$/);
});

it.each([
  'file:///website/index.html',
  'http://localhost:4173/',
  'https://example.github.io/tailfin/',
])('skips analytics when the site is served from %s', (url) => {
  const { document } = openSite({ url });
  expect(
    document.querySelector('script[data-cf-beacon], script[src*="cloudflareinsights.com"]'),
  ).toBeNull();
});

it.each([
  ['macOS', 'arm', 'Macintosh; Intel Mac OS X', 'Tailfin-macOS-arm64.dmg'],
  ['macOS', 'x86', 'Macintosh; Intel Mac OS X', 'Tailfin-macOS-x64.dmg'],
  ['Windows', 'x86', 'Windows NT 10.0; Win64; x64', 'Tailfin-Windows-x64.exe'],
])(
  'directly downloads the matching %s %s installer and keeps both alternatives',
  async (platform, architecture, userAgent, file) => {
    const { document, primary } = openSite({ platform, architecture, userAgent });
    await vi.waitFor(() => expect(primary.download).toBe(file));
    expect(primary.href).toBe(
      'https://github.com/felixpy/tailfin/releases/latest/download/' + file,
    );
    expect(document.querySelector('.shortcuts [hidden]').download).toBe(file);
    expect(document.querySelectorAll('.shortcuts [download]:not([hidden])')).toHaveLength(2);
  },
);

it.each([
  { platform: 'macOS', userAgent: 'Macintosh; Intel Mac OS X' },
  { platform: 'Windows', architecture: 'arm', userAgent: 'Windows NT 10.0; Win64; x64' },
  { platform: 'Windows', architecture: 'x86', bitness: '32' },
  { platform: 'Windows', userAgent: 'Windows NT 10.0; Win64; x64' },
])(
  'leaves the architecture choice to the visitor for unsupported or ambiguous platforms (%o)',
  async (options) => {
    const { document, chooser, primary } = openSite(options);
    await vi.waitFor(() => expect(primary.getAttribute('aria-haspopup')).toBe('dialog'));
    primary.click();
    expect(chooser.open).toBe(true);
    expect(chooser.querySelectorAll('[download]')).toHaveLength(3);
    expect(document.querySelectorAll('.shortcuts [download]:not([hidden])')).toHaveLength(3);
    document.querySelector('a[href="#security"]').click();
    expect(document.querySelector('#security').open).toBe(true);
  },
);

it('recognizes a 32-bit browser on 64-bit Windows', async () => {
  const { primary } = openSite({
    platform: 'Windows',
    architecture: 'x86',
    bitness: '32',
    wow64: true,
  });
  await vi.waitFor(() => expect(primary.download).toBe('Tailfin-Windows-x64.exe'));
});

it.each([
  { mobile: true },
  { desktop: false },
  { saveData: true },
  { reducedData: true },
  { reducedMotion: true },
  { userAgent: 'iPhone Mobile Safari' },
])('never loads the video when the visitor needs a still (%o)', (options) => {
  const { video, document } = openSite(options);
  expect(video.hasAttribute('src')).toBe(false);
  expect(video.play).not.toHaveBeenCalled();
  expect(document.querySelector('#motion').hidden).toBe(true);
});

it('pauses offscreen, respects manual pause and unloads when data saving is enabled', () => {
  const { window, document, video, visible } = openSite();
  const control = document.querySelector('#motion');
  expect(video.getAttribute('src')).toBe('./flight.mp4');
  expect(control.hidden).toBe(false);
  visible(false);
  expect(video.pause).toHaveBeenCalledOnce();
  visible(true);
  expect(video.play).toHaveBeenCalledTimes(2);
  control.click();
  visible(false);
  visible(true);
  expect(video.play).toHaveBeenCalledTimes(2);
  expect(control.getAttribute('aria-label')).toContain('Play');
  control.click();
  expect(video.play).toHaveBeenCalledTimes(3);
  window.navigator.connection.saveData = true;
  window.navigator.connection.dispatchEvent(new window.Event('change'));
  expect(control.hidden).toBe(true);
  expect(video.hasAttribute('src')).toBe(false);
  expect(video.load).toHaveBeenCalledOnce();
});

it('restores the still and stops retrying if decoding fails after playback starts', () => {
  const { window, document, video, visible } = openSite();
  expect(video.classList.contains('ready')).toBe(true);
  video.dispatchEvent(new window.Event('error'));
  visible(false);
  visible(true);
  expect(video.classList.contains('ready')).toBe(false);
  expect(video.hasAttribute('src')).toBe(false);
  expect(video.play).toHaveBeenCalledOnce();
  expect(document.querySelector('#motion').hidden).toBe(true);
});
