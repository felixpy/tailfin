import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { GITHUB_MARK_PATH } from '../../src/aircraft/github-mark.ts';

export const DEFAULT_CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const CHROME_BIN = process.env.CHROME_BIN || DEFAULT_CHROME_BIN;
export const CDP_PORT = Number(process.env.SHOWCASE_CDP_PORT || 9246);

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener('close', ({ code }) => {
      for (const item of this.pending.values())
        item.reject(new Error('Chrome connection closed (' + code + ')'));
      this.pending.clear();
    });
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          rej(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        } else {
          res(msg.result);
        }
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method);
        if (handlers) for (const fn of handlers) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((res, rej) => {
      if (this.ws.readyState !== WebSocket.OPEN)
        return rej(new Error('Chrome disconnected during ' + method));
      const timer = setTimeout(
        () => {
          this.pending.delete(id);
          rej(new Error('Chrome timed out during ' + method));
        },
        method === 'Runtime.evaluate' ? 150_000 : 30_000,
      );
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          res(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          rej(error);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression, awaitPromise = true) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Runtime error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`,
      );
    }
    return res.result?.value;
  }
}

export function launchChrome({
  chromeBin = CHROME_BIN,
  cdpPort = CDP_PORT,
  profileDir,
  width,
  height,
}) {
  return spawn(
    chromeBin,
    [
      '--headless=new',
      '--mute-audio',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--enable-unsafe-webgpu',
      '--use-gl=angle',
      '--use-angle=metal',
      '--ignore-gpu-blocklist',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
}

export async function connectCDP(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const tabs = await res.json();
      const page = tabs.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resOpen, rejOpen) => {
          ws.addEventListener('open', resOpen, { once: true });
          ws.addEventListener('error', rejOpen, { once: true });
        });
        return new CDPClient(ws);
      }
    } catch {}
    await sleep(250);
  }
  throw new Error('Timed out waiting for Chrome CDP');
}

export async function renderWatermarkPng(cdp, outputPath, width, height, handle, pos) {
  const scale = Math.min(width, height) / 1080;
  const vertical = pos.startsWith('t') ? 'top' : 'bottom';
  const horizontal = pos.endsWith('r') ? 'right' : 'left';
  const escapedHandle = handle
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

  const html = `<!doctype html>
<meta charset="utf-8">
<style>
  body { margin: 0; background: transparent; overflow: hidden; }
  .wm {
    position: fixed;
    ${vertical}: ${34 * scale}px;
    ${horizontal}: ${38 * scale}px;
    display: flex;
    align-items: center;
    gap: ${7 * scale}px;
    color: rgba(255, 252, 245, .91);
    font: 600 ${23.5 * scale}px/1 -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
    text-rendering: geometricPrecision;
    -webkit-font-smoothing: antialiased;
    filter: drop-shadow(0 ${0.6 * scale}px ${scale}px rgba(10, 16, 30, .7))
            drop-shadow(0 ${0.4 * scale}px ${3 * scale}px rgba(9, 15, 27, .48));
  }
</style>
<div class="wm">
  <svg width="${29 * scale}" height="${29 * scale}" viewBox="0 0 24 24" fill="currentColor">
    <path d="${GITHUB_MARK_PATH}"/>
  </svg>
  <span>${escapedHandle}</span>
</div>`;

  await cdp.send('Emulation.setDefaultBackgroundColorOverride', {
    color: { r: 0, g: 0, b: 0, a: 0 },
  });
  await cdp.send('Page.navigate', {
    url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
  });
  await sleep(350);
  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
  });
  writeFileSync(outputPath, Buffer.from(shot.data, 'base64'));
  await cdp.send('Emulation.setDefaultBackgroundColorOverride');
}

export async function waitForStageReady(cdp, slug, width, height) {
  for (let i = 0; i < 180; i++) {
    const ready = await cdp.eval(`
      Boolean(
        window.__STAGE__ &&
        window.__STAGE__.sceneId === ${JSON.stringify(slug)} &&
        typeof window.__STAGE__.stepFrame === 'function' &&
        window.__STAGE__.getCanvas() &&
        window.__STAGE__.getCanvas().width >= ${width} &&
        window.__STAGE__.getCanvas().height >= ${height}
      )
    `);
    if (ready) return;
    await sleep(250);
  }
  throw new Error(`Stage unavailable for ${slug}`);
}

const smoothstep = (t) => t * t * (3 - 2 * t);

function serializeArg(value) {
  return value === undefined ? 'undefined' : JSON.stringify(value);
}

export async function applyFrameDirector(
  cdp,
  { frame, instantByFrame, dragTracks, zoomTracks, centerX, centerY },
) {
  const cues = instantByFrame.get(frame);
  if (cues) {
    for (const cue of cues) {
      if (cue.key) {
        const modifier = cue.key === 'Shift';
        await cdp.send('Input.dispatchKeyEvent', {
          type: cue.down ? 'keyDown' : 'keyUp',
          code: modifier ? 'ShiftLeft' : 'Key' + cue.key,
          key: modifier || cue.shift ? cue.key : cue.key.toLowerCase(),
          modifiers: cue.shift ? 8 : 0,
          windowsVirtualKeyCode: modifier ? 16 : cue.key.charCodeAt(0),
        });
      }
      if (cue.shot !== undefined) {
        await cdp.eval(`window.__STAGE__.call('setShot', ${Number(cue.shot)})`);
      }
      if (cue.call !== undefined) {
        const argExpr = Array.isArray(cue.args) ? `, ${cue.args.map(serializeArg).join(', ')}` : '';
        const result = await cdp.eval(
          `window.__STAGE__.call(${JSON.stringify(cue.call)}${argExpr})`,
        );
        if (cue.call === 'actorCommand' && result !== true)
          throw new Error('Unavailable actor command: ' + cue.args.join(' '));
      }
      if (typeof cue.timeScale === 'number') {
        await cdp.eval(`window.__STAGE__.setTimeScale(${cue.timeScale})`);
      }
    }
  }

  for (const track of dragTracks) {
    if (frame < track.startFrame || frame > track.endFrame) continue;
    const button = track.pan ? 'right' : 'left';
    const buttons = track.pan ? 2 : 1;
    if (frame === track.startFrame) {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: centerX,
        y: centerY,
        button,
        buttons,
        clickCount: 1,
      });
      continue;
    }
    const u = (frame - track.startFrame) / (track.endFrame - track.startFrame);
    const ease = track.easing === 'linear' ? u : smoothstep(u);
    const travel = ease * (track.pan ? centerY * 2 : 1);
    const x = centerX + track.dx * travel;
    const y = centerY + track.dy * travel;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button, buttons });
    if (frame === track.endFrame) {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x,
        y,
        button,
        buttons: 0,
        clickCount: 1,
      });
    }
  }

  for (const track of zoomTracks) {
    if (frame >= track.startFrame && frame < track.endFrame) {
      const frames = track.endFrame - track.startFrame;
      const index = frame - track.startFrame;
      const travel = track.ease
        ? smoothstep((index + 1) / frames) - smoothstep(index / frames)
        : 1 / frames;
      const stepDelta = track.deltaY * travel;
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: centerX,
        y: centerY,
        deltaX: 0,
        deltaY: stepDelta,
      });
    }
  }
}
