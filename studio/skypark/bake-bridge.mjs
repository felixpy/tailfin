import { Vector3 } from 'three/webgpu';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const dir = 'plugins/builtin/skypark/';
const {
  module: { DisposableBag },
} = await catalogModule(root, 'engine/core/disposable.ts');
const {
  module: { bridgeComponents },
} = await catalogModule(root, dir + 'bridge.ts');
const {
  module: { unwrapBridge },
} = await catalogModule(root, dir + 'bridge-atlas.ts');

const paint = new Proxy(
  {},
  {
    get() {
      return () => paint;
    },
  },
);
globalThis.document = { createElement: () => ({ getContext: () => paint }) };
globalThis.Path2D = Object;
globalThis.OffscreenCanvas = class {
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }
  getContext() {
    return paint;
  }
};

async function bake(id, trace) {
  assert.ok(['sky-gate', 'corona', 'nadir'].includes(id));
  const {
    module: { layout },
  } = await catalogModule(root, dir + id + '-layout.ts');
  const bag = new DisposableBag();
  const { body, m, ceiling } = bridgeComponents({
    bag,
    layout,
    id,
    lighting: { sunElevation: 28, sunAzimuth: 76 },
  });
  const charts = [];
  const { width, height, stamp } = unwrapBridge(
    body,
    ({ start, du, dv, normal, x, y, width: w, height: h }) => {
      assert.ok(w <= 1536 && y + h < 4096);
      charts.push(
        x,
        y,
        w,
        h,
        ...start.toArray(),
        ...du.toArray(),
        ...dv.toArray(),
        ...normal.toArray(),
      );
    },
  );
  const chunks = [];
  let faces = 0;
  const lights = [];
  body.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    const mat = mesh.material;
    const fixture = mat === m.lamp || mat === ceiling || mat.name === 'Bridge · bonded display';
    if (mat.emissiveMap && !fixture) return;
    const pos = g.getAttribute('position');
    const count = g.index?.count ?? pos.count;
    const v = new Vector3();
    const coords = new Float32Array(count * 4);
    for (let j = 0; j < count; j++) {
      v.fromBufferAttribute(pos, g.index?.getX(j) ?? j)
        .applyMatrix4(mesh.matrixWorld)
        .multiplyScalar(0.001);
      const k = 12 * Math.floor(j / 3) + (j % 3) * 3;
      v.toArray(coords, k);
      if (j % 3 === 2) mat.color.toArray(coords, k + 3);
    }
    chunks.push(Buffer.from(coords.buffer));
    faces += count / 3;
    if (!fixture) return;
    g.computeBoundingBox();
    const center = g.boundingBox
      .getCenter(new Vector3())
      .applyMatrix4(mesh.matrixWorld)
      .multiplyScalar(0.001);
    const extent = g.boundingBox.getSize(new Vector3());
    const basis = [0, 1, 2].map((i) =>
      new Vector3().setFromMatrixColumn(mesh.matrixWorld, i).multiplyScalar(0.001),
    );
    const sides = [0, 1, 2].toSorted((a, b) => extent.getComponent(b) - extent.getComponent(a));
    const [a, b, c] = sides;
    const u = basis[a].multiplyScalar(extent.getComponent(a));
    const w = basis[b].multiplyScalar(extent.getComponent(b));
    const v0 = basis[c];
    if (v0.dot(new Vector3(0, 0, 0.43).sub(center)) < 0) v0.negate();
    center.addScaledVector(v0, extent.getComponent(c) / 2);
    lights.push(
      ...center.toArray(),
      ...u.toArray(),
      ...w.toArray(),
      ...v0.normalize().toArray(),
      mat.emissiveMap ? 1 : 0,
    );
  });
  bag.dispose();
  const params = Int32Array.of(width, height, faces, charts.length / 16, lights.length / 13);
  const bytes = width * height * 4;
  console.log(
    id,
    width,
    height,
    faces,
    'triangles',
    charts.length / 16,
    'charts',
    lights.length / 13,
    'fixtures',
  );
  const pixels = execFileSync(trace, [process.env['BRIDGE_SAMPLES'] ?? '144'], {
    input: Buffer.concat([
      Buffer.from(params.buffer),
      Buffer.from(new Float32Array(charts).buffer),
      Buffer.from(new Float32Array(lights).buffer),
      ...chunks,
    ]),
    maxBuffer: bytes + 4096,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const field = Buffer.concat([
    Buffer.from(Uint32Array.of(0x52424654, width, height, stamp).buffer),
    pixels,
  ]);
  assert.equal(field.length, bytes + 16);
  const packed = gzipSync(field, { level: 9 });
  writeFileSync(resolve(root, 'src', dir, 'bridge-' + id + '.bin'), packed);
  console.log(id, packed.length, 'bytes');
}
const temp = mkdtempSync(join(tmpdir(), 'tailfin-bridge-'));
try {
  const trace = join(temp, 'trace');
  execFileSync(
    'c++',
    ['-std=c++17', '-O3', '-pthread', join(import.meta.dirname, 'bridge.cpp'), '-o', trace],
    { stdio: 'inherit' },
  );
  const ships = process.argv.slice(2);
  for (const id of ships.length ? ships : ['sky-gate', 'corona', 'nadir']) await bake(id, trace);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
