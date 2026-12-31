import { DisposableBag } from '@engine/core/disposable';
import {
  DataTexture,
  Group,
  Mesh,
  MeshPhysicalNodeMaterial,
  type Node,
  Raycaster,
  TextureNode,
  Vector3,
} from 'three/webgpu';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  collectorHeight,
  collectors,
  root,
  tip,
} from '@/plugins/builtin/skypark/corona-collectors';
import { finishes, surfaces } from '@/plugins/builtin/skypark/corona-finishes';
import { pitch, radial } from '@/plugins/builtin/skypark/corona-geometry';
import { layout } from '@/plugins/builtin/skypark/corona-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';

describe('Corona photovoltaic shutters', () => {
  const bag = new DisposableBag();
  let array: Mesh;
  let terminals: Mesh;
  let alloy: Mesh;
  let roof: Mesh[];
  const access = root + ((tip - root) * 10) / 27;
  const inspect = (angle: number, r: number, x = 0) =>
    new Raycaster(radial(angle, r, 110, x), new Vector3(0, -1, 0), 0, 31).intersectObjects(roof);

  beforeAll(() => {
    const ctx: ShipContext = {
      id: 'corona',
      layout,
      bag,
      lighting: { sunAzimuth: 215, sunElevation: 42 },
      reduceFlashes: () => false,
      sampleElevation: () => 0,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
    };
    const s = surfaces(finishes(ctx));
    for (let i = 0; i < 32; i++) collectors(s, i);
    array = new Mesh(s.array.geometry(ctx), s.array.finish);
    terminals = new Mesh(s.ceramic.geometry(ctx), s.ceramic.finish);
    alloy = new Mesh(s.alloy.geometry(ctx), s.alloy.finish);
    roof = [
      array,
      terminals,
      alloy,
      new Mesh(s.paint.geometry(ctx), s.paint.finish),
      new Mesh(s.carbon.geometry(ctx), s.carbon.finish),
    ];
  });
  afterAll(() => bag.dispose());

  it('keeps the glass, exposed rails and perimeter gasket distinct in one linear map', () => {
    const material = array.material;
    if (!(material instanceof MeshPhysicalNodeMaterial)) throw new Error('Missing PV finish');
    const packed = (source: Node | null) => {
      const graph = new Set<Node>(source ? [source] : []);
      for (const node of graph) {
        if (node instanceof TextureNode && node.value instanceof DataTexture) return node.value;
        for (const input of node.getChildren()) graph.add(input);
      }
      throw new Error('Missing photovoltaic coating');
    };
    const map = packed(material.metalnessNode);
    expect(packed(material.roughnessNode)).toBe(map);
    expect(packed(material.aoNode)).toBe(packed(material.normalNode));
    const pixels = map.image.data;
    if (!(pixels instanceof Uint8Array)) throw new Error('Expected a linear byte texture');
    let glass = 0,
      gasket = 0,
      rail = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const roughness = pixels[i + 1]! / 255;
      const metalness = pixels[i + 2]! / 255;
      if (metalness < 0.05 && roughness < 0.3) glass++;
      if (metalness < 0.05 && roughness > 0.6) gasket++;
      if (metalness > 0.8) rail++;
    }
    const area = pixels.length / 4;
    expect(glass / area).toBeGreaterThan(0.75);
    expect(gasket / area).toBeGreaterThan(0.01);
    expect(rail / area).toBeGreaterThan(0.01);
  });

  it('keeps the optical basis perpendicular on both sides of every joint', () => {
    const g = array.geometry;
    const normals = g.getAttribute('normal'),
      tangents = g.getAttribute('tangent');
    const n = new Vector3(),
      t = n.clone();
    let up = 1,
      error = 0;
    for (let i = 0; i < normals.count; i++) {
      n.fromBufferAttribute(normals, i);
      t.fromBufferAttribute(tangents, i);
      up = Math.min(up, n.y);
      error = Math.max(
        error,
        Math.abs(1 - n.length()),
        Math.abs(1 - t.length()),
        Math.abs(t.dot(n)),
      );
    }
    expect(up).toBeGreaterThan(0.99);
    expect(error).toBeLessThan(0.00001);
  });

  it('leaves no unwelded edges inside the curved collection surface', () => {
    const g = array.geometry;
    const index = g.index!.array;
    const p = g.getAttribute('position');
    const keys = Array.from({ length: p.count }, (_, i) =>
      [p.getX(i), p.getY(i), p.getZ(i)].join(','),
    );
    const edges = new Map<string, [number, number]>();
    for (let i = 0; i < index.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = index[i + j]!,
          b = index[i + ((j + 1) % 3)]!;
        if (!edges.delete(keys[b] + '|' + keys[a])) edges.set(keys[a] + '|' + keys[b], [a, b]);
      }
    const trim = alloy.geometry.getAttribute('position');
    const metal = alloy.geometry.index!.array;
    const points = Array.from({ length: trim.count }, (_, i) =>
      [trim.getX(i), trim.getY(i), trim.getZ(i)].join(','),
    );
    const attached = new Set<string>();
    for (let i = 0; i < metal.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = points[metal[i + k]!]!,
          b = points[metal[i + ((k + 1) % 3)]!]!;
        attached.add(b + '|' + a);
      }
    }
    const splits = new Set<number>();
    const borders = new Set<number>();
    let missing = 0;
    let worst = 0;
    for (const [edge, [a, b]] of edges) {
      const r = Math.hypot(p.getX(a), p.getZ(a)),
        q = Math.hypot(p.getX(b), p.getZ(b));
      if (Math.abs(r - q) < 0.001) {
        const end = Math.min(Math.abs(r - root), Math.abs(r - tip));
        if (end < 0.001) continue;
        borders.add(Math.round(r * 100));
        worst = Math.max(worst, Math.abs(Math.abs(r - access) - 1.24));
      } else {
        const theta = Math.atan2(p.getX(a), -p.getZ(a));
        const distance = Math.sin(theta) * p.getZ(b) + Math.cos(theta) * p.getX(b);
        worst = Math.max(worst, Math.abs(distance));
        splits.add(Math.round(theta * 10000));
      }
      if (!attached.has(edge)) missing++;
    }
    expect(missing).toBe(0);
    expect(borders.size).toBe(2);
    expect(worst).toBeLessThan(0.001);
    expect(splits.size).toBe(128);
  });

  it('crowns the glass by five metres while retaining the two roof bearing heights', () => {
    expect(collectorHeight(root)).toBeCloseTo(88, 4);
    expect(collectorHeight(tip)).toBeCloseTo(89.964, 4);
    const center = (root + tip) / 2;
    for (let i = 0; i < 32; i++) {
      const [pane] = inspect((i + 0.27) * pitch, center);
      expect(pane?.object).toBe(array);
      const rise = pane!.point.y - (88 + 89.964) / 2;
      expect(rise).toBeGreaterThan(4);
      expect(rise).toBeLessThan(6);
    }
    for (const mesh of roof) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.min.y).toBeGreaterThan(85);
      expect(mesh.geometry.boundingBox!.max.y).toBeLessThan(97);
    }
  });

  it('keeps upward-facing photovoltaic glass over at least 97% of the projected wing', () => {
    const p = array.geometry.getAttribute('position');
    const indices = array.geometry.index!.array;
    let area = 0,
      smallest = Infinity;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i]!,
        b = indices[i + 1]!,
        c = indices[i + 2]!;
      const x = p.getX(a),
        z = p.getZ(a);
      const projected = ((p.getZ(b) - z) * (p.getX(c) - x) - (p.getX(b) - x) * (p.getZ(c) - z)) / 2;
      area += projected;
      smallest = Math.min(projected, smallest);
    }
    expect(smallest).toBeGreaterThan(0);
    const coverage = area / (Math.PI * (tip * tip - root * root));
    expect(coverage).toBeGreaterThan(0.97);
    expect(coverage).toBeLessThan(1);
  });

  it('seats the hatch covers on alternating spokes with four larger access ports', () => {
    let pods = 0,
      mains = 0;
    for (let i = 0; i < 32; i++) {
      const [top] = inspect(i * pitch, 1347, 0.27);
      const rise = top!.point.y - collectorHeight(1347);
      if (rise > 1) pods++;
      if (rise > 2.2) mains++;
      expect(rise > 1).toBe(i % 2 === 0);
      expect(rise > 2.2).toBe(i % 8 === 0);
    }
    expect(pods).toBe(16);
    expect(mains).toBe(4);
  });

  it('meets each single-layer seam and the annular walk without a second top skin', () => {
    const skin = (a: number, r: number, x: number) => {
      const hits = inspect(a, r, x);
      expect(hits).toHaveLength(1);
      return hits[0]!.object;
    };
    for (const i of [0, 5, 11, 16, 23, 31]) {
      const a = i * pitch;
      const mid = a + pitch / 2;
      expect(skin(a, 1428, 1.05)).toBe(terminals);
      expect(skin(a, 1428, 1.51)).toBe(alloy);
      expect(skin(a, 1428, 1.85)).toBe(array);
      expect(skin(mid, 1428, 0.12)).toBe(alloy);
      expect(skin(mid, 1428, 0.36)).toBe(array);
      const lane = a + 0.27 * pitch;
      expect(skin(lane, access, 0)).not.toBe(array);
      for (const side of [-1, 1]) expect(skin(lane, access + side * 1.45, 0)).toBe(array);
    }
  });

  it('covers the annulus with solar cells up to the service seams', () => {
    for (let i = 0; i < 32; i++) {
      for (const r of [root + 4, (root + tip) / 2, tip - 4]) {
        const hits = (position: number) =>
          new Raycaster(
            radial((i + position) * pitch, r, 110),
            new Vector3(0, -1, 0),
            0,
            100,
          ).intersectObject(array);
        expect(hits(0)).toHaveLength(0);
        for (const p of [0.02, 0.27, 0.49, 0.51, 0.73, 0.98])
          expect(hits(p).length).toBeGreaterThan(0);
      }
    }
  });
  it('ties both ends of each paired shutter to a recessed terminal', () => {
    for (let i = 0; i < 32; i++)
      for (const r of [root, tip]) {
        const probe = new Raycaster(
          radial((i + 0.5) * pitch, r, 110),
          new Vector3(0, -1, 0),
          0,
          87,
        );
        expect(probe.intersectObject(array)).toHaveLength(0);
        expect(probe.intersectObject(terminals).length).toBeGreaterThan(0);
      }
  });
});
