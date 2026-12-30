import { cityBlocks, cityGeometry } from './city-geometry';
import type { BlockResult, BlockTile } from './city-tiles';
import { surfaceEndpoint } from '../streaming/surface-tiles';

const running = new Map<string, AbortController>();
let queue: BlockTile[] = [];
let endpoint: Promise<string | null> | null = null;

async function metadata() {
  const response = await fetch('https://tiles.openfreemap.org/planet', {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  });
  return response.ok ? surfaceEndpoint(await response.json()) : null;
}
async function request(tile: BlockTile, controller: AbortController) {
  const { signal } = controller;
  const reply: BlockResult = {
    key: tile.key,
    meters: tile.meters,
    mesh: null,
    detailed: !!tile.detailed,
  };
  try {
    endpoint ??= metadata();
    const root = await endpoint;
    if (!root) endpoint = null;
    if (!root || signal.aborted) return;
    const response = await fetch(root + tile.key + '.pbf', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(9_000)]),
      credentials: 'omit',
      redirect: 'error',
    });
    if (!response.ok || signal.aborted) return;
    const bytes = await response.arrayBuffer();
    if (!signal.aborted && bytes.byteLength < 6_000_000) {
      const nearby = tile.detailed ? cityGeometry() : undefined;
      reply.mesh = cityBlocks(bytes, tile.meters, tile.key, nearby);
      if (nearby?.indices.length) reply.infill = nearby.finish();
    }
  } catch {
    if (!signal.aborted) endpoint = null;
  } finally {
    if (!signal.aborted) {
      const transfer: Transferable[] = [];
      for (const mesh of [reply.mesh, reply.infill])
        if (mesh) transfer.push(mesh.vertices.buffer, mesh.indices.buffer);
      globalThis.postMessage(reply, { transfer });
    }
    if (running.get(tile.key) === controller) running.delete(tile.key);
    pump();
  }
}
function pump() {
  while (queue.length && running.size < 2) {
    const tile = queue.shift()!;
    if (running.has(tile.key)) continue;
    const controller = new AbortController();
    running.set(tile.key, controller);
    void request(tile, controller);
  }
}

globalThis.addEventListener('message', ({ data }: MessageEvent<BlockTile[]>) => {
  const visible = new Set(data.map((t) => t.key));
  for (const [key, controller] of running)
    if (!visible.has(key)) {
      controller.abort();
      running.delete(key);
    }
  queue = data.filter((tile) => !running.has(tile.key));
  pump();
});
