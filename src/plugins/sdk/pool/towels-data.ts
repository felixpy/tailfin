import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';

export interface TowelPlacement {
  readonly kind: 'drape' | 'stack';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw?: number;
  readonly seat?: 'gallery' | 'window' | 'flat';
}

const stampSize = 192 * 192;
export const weaveSize = 256;

export function decodeTowels(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x54465431) throw new Error('Invalid terry cloth asset');
  let cursor = 4;
  function take(length: number) {
    const start = cursor;
    cursor += length;
    if (cursor > bytes.length) throw new Error('Truncated terry cloth asset');
    return bytes.subarray(start, cursor);
  }
  function columns(rows: number, count: number) {
    const deltas = take(rows * count * 2);
    const values = new Uint16Array(rows * count);
    for (let c = 0; c < count; c++) {
      let value = 0;
      for (let i = 0; i < rows; i++) {
        const at = i + c * rows * 2;
        value += deltas[at]! | (deltas[at + rows]! << 8);
        values[i * count + c] = value;
      }
    }
    return values;
  }
  function pattern() {
    const vertices = view.getUint16(cursor, true);
    const faces = view.getUint16(cursor + 2, true);
    cursor += 4;
    const values = columns(vertices, 5);
    const quads = columns(faces, 4);
    if (quads.some((index) => index >= vertices)) throw new Error('Invalid terry cloth face');
    const ao = take(vertices);
    const wet = take(vertices);
    const contact = take(stampSize);
    return { vertices, values, quads, ao, wet, contact };
  }
  const loops = take(weaveSize * weaveSize);
  const drape = pattern();
  const stack = pattern();
  if (cursor !== bytes.length) throw new Error('Unexpected terry cloth payload');
  return { loops, drape, stack };
}

export type TowelAssets = ReturnType<typeof decodeTowels>;

const requests = new WeakMap<VehicleContext['bag'], Promise<TowelAssets>>();

export function fetchTowels(ctx: VehicleContext) {
  const pending = requests.get(ctx.bag);
  if (pending) return pending;
  const controller = new AbortController();
  ctx.bag.add(() => {
    controller.abort();
    requests.delete(ctx.bag);
  });
  const task = fetch(new URL('./towels.bin', import.meta.url), { signal: controller.signal }).then(
    async (response) => {
      if (!response.ok || !response.body) throw new Error('Missing towel asset');
      const data = response.body.pipeThrough(new DecompressionStream('gzip'));
      return decodeTowels(new Uint8Array(await new Response(data).arrayBuffer()));
    },
  );
  requests.set(ctx.bag, task);
  void task.catch(() => requests.delete(ctx.bag));
  return task;
}

export function stitchTowels(
  ctx: VehicleContext,
  assets: TowelAssets,
  placements: readonly TowelPlacement[],
) {
  const count = placements.reduce((n, p) => n + assets[p.kind].vertices, 0);
  const corners = placements.reduce((n, p) => n + assets[p.kind].quads.length, 0);
  const positions = new Float32Array(count * 3);
  const coords = new Float32Array(count * 2);
  const nap = new Uint8Array(count * 4);
  const indices = count > 65535 ? new Uint32Array(corners * 1.5) : new Uint16Array(corners * 1.5);
  let base = 0,
    at = 0;
  for (const placement of placements) {
    const { x, y, z, yaw = 0, kind } = placement;
    const { vertices, values, quads, ao, wet } = assets[kind];
    const signed = new Int16Array(values.buffer);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (let i = 0; i < vertices; i++) {
      const k = base + i;
      const u = signed[5 * i]! / 32768,
        v = signed[5 * i + 1]! / 32768;
      positions[3 * k] = x + c * u - s * v;
      positions[3 * k + 1] = y + signed[5 * i + 2]! / 32768;
      positions[3 * k + 2] = z - s * u - c * v;
      coords[2 * k] = (values[5 * i + 3]! - 256) / 54000;
      coords[2 * k + 1] = (values[5 * i + 4]! - 256) / 54000;
      nap[4 * k] = ao[i]!;
      nap[4 * k + 1] = wet[i]!;
      nap[4 * k + 2] = kind === 'drape' ? 255 : 0;
    }
    for (let i = 0; i < quads.length; i += 4) {
      const a = base + quads[i]!,
        b = base + quads[i + 1]!,
        c0 = base + quads[i + 2]!,
        d = base + quads[i + 3]!;
      indices[at++] = a;
      indices[at++] = b;
      indices[at++] = c0;
      indices[at++] = a;
      indices[at++] = c0;
      indices[at++] = d;
    }
    base += vertices;
  }
  const geometry = ctx.bag.track(new T.BufferGeometry());
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.BufferAttribute(coords, 2));
  geometry.setAttribute('nap', new T.BufferAttribute(nap, 4, true));
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}
