import { DisposableBag } from '@engine/core/disposable';
import {
  Group,
  Mesh,
  Raycaster,
  TextureNode,
  Vector3,
  type Node,
  type Object3D,
  type Texture,
} from 'three/webgpu';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cap } from '@/plugins/builtin/skypark/nadir-cap';
import { hull } from '@/plugins/builtin/skypark/nadir-curve';
import { suspension } from '@/plugins/builtin/skypark/nadir-suspension';
import { Frame } from '@/plugins/builtin/skypark/nadir-frame';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { fanAngle, fans, orbit } from '@/plugins/builtin/skypark/nadir-lift';
import { polar } from '@/plugins/builtin/skypark/nadir-frame';
import { terraces } from '@/plugins/builtin/skypark/nadir-terraces';
import { promenade } from '@/plugins/builtin/skypark/promenade-layout';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';
import { indexStaticRaycasts } from './static-raycasts';

function isMesh(object: Object3D): object is Mesh {
  return object instanceof Mesh;
}

function sample(root: Node | null, map: Texture | null) {
  if (!root || !map) throw Error('Missing surface map');
  const nodes = new Set<Node>([root]);
  for (const node of nodes) {
    if (node instanceof TextureNode && node.value === map) return node;
    for (const child of node.getChildren()) nodes.add(child);
  }
  throw Error('No sample of ' + map.name);
}

describe('Nadir pressure shell and outer frame', () => {
  const bag = new DisposableBag();
  let housing: Frame, frame: Frame, upper: Frame;
  beforeAll(() => {
    const context: ShipContext = {
      id: 'nadir',
      bag,
      layout,
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
      lighting: { sunElevation: 23, sunAzimuth: 143 },
      sampleElevation: () => 0,
      reduceFlashes: () => false,
    };
    frame = new Frame(context);
    housing = new Frame(context, frame.paint);
    upper = new Frame(context, frame.paint);
  });
  afterAll(() => bag.dispose());

  it('keeps clearcoat relief aligned with the underlying panels and reads the packed channels once', () => {
    const { red, white, slate } = frame.paint;
    for (const surface of [red, white]) {
      const relief = sample(surface.normalNode, surface.normalMap);
      expect(sample(surface.clearcoatNormalNode, surface.normalMap)).toBe(relief);
    }
    for (const surface of [red, white, slate]) {
      const packed = sample(surface.aoNode, surface.aoMap);
      expect(sample(surface.roughnessNode, surface.roughnessMap)).toBe(packed);
      expect(sample(surface.metalnessNode, surface.metalnessMap)).toBe(packed);
    }
  });

  it('screens all three intakes under one fore-aft observation deck', () => {
    cap(upper);
    const capMesh = upper.assemble();
    indexStaticRaycasts(capMesh);
    const meshes = capMesh.children;
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 600);
    function probe(origin: Vector3) {
      ray.ray.origin.copy(origin);
      const hit = ray.intersectObjects(meshes, false)[0];
      if (!hit || !isMesh(hit.object))
        throw Error('Missing intake section at ' + origin.toArray().join(', '));
      return { finish: hit.object.material, y: hit.point.y };
    }
    expect(fans).toBe(3);
    for (let i = 0; i < fans; i++) {
      const rotorBearing = fanAngle(i);
      const centre = polar(rotorBearing, [orbit, 1300]);
      for (let j = 0; j < 12; j++) {
        for (const radius of [0, 115, 165]) {
          const roof = probe(
            centre.clone().add(polar((j * Math.PI) / 6 + Math.PI / 30, [radius, 0])),
          );
          expect(roof.y).toBeGreaterThan(980);
        }
      }
    }
    for (const z of [-360, -235, -155]) {
      const clerestory = probe(new Vector3(46, 1300, z));
      expect(clerestory.finish === upper.paint.glass).toBe(true);
      expect(clerestory.y).toBeGreaterThan(1097);
      expect(probe(new Vector3(398, 1300, z)).y).toBeLessThan(1022);
    }
    expect(probe(new Vector3(0, 1300, 365)).y).toBeGreaterThan(1170);
  });

  it('keeps both banks of windows recessed, with outward normals and a measured reflection envelope', () => {
    terraces(housing);
    const panes = housing
      .assemble()
      .children.filter(isMesh)
      .find((m) => m.material === frame.paint.pressureGlass);
    if (!panes) throw Error('Missing atrium glass');
    const p = panes.geometry.getAttribute('position');
    const n = panes.geometry.getAttribute('normal');
    const uv = panes.geometry.getAttribute('uv');
    const light = panes.geometry.getAttribute('color');
    let depthError = 0,
      clearanceError = 0,
      alignment = 1,
      nearest = Infinity,
      farthest = 0;
    let shade = 1,
      bright = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i),
        r = Math.hypot(x, z);
      depthError = Math.max(depthError, Math.abs(hull(y) - r - 1.49));
      nearest = Math.min(nearest, uv.getX(i));
      farthest = Math.max(farthest, uv.getX(i));
      alignment = Math.min(alignment, (x * n.getX(i) + z * n.getZ(i)) / r);
      const height = ((y < 500 ? 117 : 110) * 22) / 32 - 2.58;
      clearanceError = Math.max(clearanceError, Math.abs(uv.getX(i) + uv.getY(i) - height));
      shade = Math.min(shade, light.getX(i));
      bright = Math.max(bright, light.getX(i));
    }
    expect(depthError).toBeLessThan(0.01);
    expect(alignment).toBeGreaterThan(0);
    expect(clearanceError).toBeLessThan(0.01);
    expect(nearest).toBeGreaterThan(-0.01);
    expect(farthest).toBeGreaterThan(30);
    expect(shade).toBeGreaterThan(0);
    expect(bright - shade).toBeGreaterThan(0.08);
  });

  it('keeps all load-bearing structure inside the walking deck and follows the neck profile', () => {
    suspension(frame);
    const structure = frame.assemble();
    let reach = 0;
    for (const mesh of structure.children.filter(isMesh)) {
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y >= 330 && y <= 708)
          reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)) - hull(y));
      }
    }
    expect(reach).toBeLessThan(5);
    for (const y of [promenade.floor - 1.1, promenade.floor, promenade.ceiling + 1.2]) {
      let clearance = Infinity;
      for (const mesh of structure.children) {
        if (!isMesh(mesh)) continue;
        const index = mesh.geometry.getIndex()!;
        const p = mesh.geometry.getAttribute('position');
        for (let j = 0; j < index.count; j++) {
          const a = index.getX(j),
            b = index.getX(j % 3 === 2 ? j - 2 : j + 1);
          const bottom = p.getY(a),
            top = p.getY(b);
          if (bottom === top || (bottom - y) * (top - y) > 0) continue;
          const t = (y - bottom) / (top - bottom);
          const x = p.getX(a) * (1 - t) + p.getX(b) * t;
          const z = p.getZ(a) * (1 - t) + p.getZ(b) * t;
          clearance = Math.min(clearance, promenade.inside - Math.hypot(x, z));
        }
      }
      expect(clearance).toBeLessThan(Infinity);
      expect(clearance).toBeGreaterThan(1.3);
    }
  });
});
