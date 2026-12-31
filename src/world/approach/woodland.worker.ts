import { surfaceEndpoint } from '../streaming/surface-tiles';
import { bakeCanopies } from './canopy-atlas';
import { plantWoodland, type Stand } from './woodland';

let endpoint: Promise<string | null> | undefined;
const requests = new Map<string, AbortController>();
let waiting: string[] = [];
let baked = false;

async function metadata() {
  const response = await fetch('https://tiles.openfreemap.org/planet', {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  return response.ok ? surfaceEndpoint(await response.json()) : null;
}

async function request(key: string, token: AbortController) {
  const { signal } = token;
  const reply: Stand = { key, stems: null };
  try {
    endpoint ??= metadata();
    const url = await endpoint;
    if (!url) endpoint = undefined;
    if (!url || signal.aborted) return;
    const response = await fetch(url + key + '.pbf', {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
    });
    if (!response.ok || signal.aborted) return;
    const bytes = await response.arrayBuffer();
    if (signal.aborted || bytes.byteLength >= 6000000) return;
    reply.stems = plantWoodland(bytes, key, (grass) => {
      reply.grass = grass;
    });
    if (!baked && reply.stems.length) {
      const atlas = bakeCanopies();
      globalThis.postMessage(atlas, { transfer: [atlas.buffer] });
      baked = true;
    }
  } catch {
    if (!signal.aborted) endpoint = undefined;
  } finally {
    if (!signal.aborted)
      globalThis.postMessage(reply, {
        transfer: [
          ...(reply.stems ? [reply.stems.buffer] : []),
          ...(reply.grass ? [reply.grass.buffer] : []),
        ],
      });
    if (requests.get(key) === token) requests.delete(key);
    pump();
  }
}

function pump() {
  while (waiting.length && requests.size < 2) {
    const key = waiting.shift()!;
    if (requests.has(key)) continue;
    const token = new AbortController();
    requests.set(key, token);
    void request(key, token);
  }
}

globalThis.addEventListener('message', ({ data }: MessageEvent<string[]>) => {
  const wanted = new Set(data);
  for (const [key, token] of requests)
    if (!wanted.has(key)) {
      token.abort();
      requests.delete(key);
    }
  waiting = data.filter((key) => !requests.has(key));
  pump();
});
