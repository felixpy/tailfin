import {
  BufferAttribute,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import { buildShip } from '@/plugins/builtin/skypark/corona';
import { radial } from '@/plugins/builtin/skypark/corona-geometry';
import { layout } from '@/plugins/builtin/skypark/corona-layout';
import { DisposableBag, type Model } from '@/plugins/sdk';
import { indexStaticRaycasts } from './static-raycasts';

let exterior: Group;

beforeAll(() => {
  const bag = new DisposableBag();
  exterior = buildShip({
    id: 'corona',
    layout,
    bag,
    lighting: { sunElevation: 18, sunAzimuth: 51 },
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
    sampleElevation: () => 0,
    reduceFlashes: () => true,
  }).exterior;
  exterior.updateMatrixWorld(true);
  indexStaticRaycasts(exterior);
  return () => bag.dispose();
});

it('decodes packed hull paint and light only inside covered MSAA samples', () => {
  const checked = new Set<string>();
  exterior.traverse((part) => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardNodeMaterial)) return;
    const paint: unknown = (part as Mesh).geometry.getAttribute('color');
    if (!(paint instanceof BufferAttribute) || paint.itemSize !== 4 || !paint.normalized) return;
    for (const input of [part.material.colorNode, part.material.emissiveNode]) {
      const modes: unknown[] = [];
      input?.traverse((node) => {
        if ('interpolationSampling' in node) modes.push(node.interpolationSampling);
      });
      expect(modes, part.name).toContain('centroid');
    }
    checked.add(part.name);
  });
  expect(checked).toContain('Corona · titanium');
  expect(checked).toContain('Corona · enamel');
});

it('fits a glazed guard, deck and room dividers on both sides of the Corona ring', () => {
  expect(exterior.getObjectByName('Terraces · planted canopy')).toBeUndefined();
  const hit = (name: string, start: Vector3, aim: Vector3) => {
    const parts = exterior.getObjectsByProperty('name', 'Corona · ' + name);
    const [first] = new Raycaster(start, aim, 0, 4).intersectObjects(parts);
    if (!first) throw new Error('Missing ' + name + ' at ' + start.toArray().join(', '));
    return first;
  };

  for (const [side, radius] of [
    [-1, 1127.18],
    [1, 1566.82],
  ] as const) {
    const angle = (16.5 * Math.PI) / 32 + 1.9 / radius;
    const floor = 31.71;
    const point = (height: number, offset = 1) =>
      radial(angle, radius + side * offset, floor + height);
    const inward = radial(angle, -side, 0);
    const foot = hit('enamel', point(0.07), inward);
    const pane = hit('pressure glazing', point(0.8), inward);
    const cap = hit('titanium', point(1.12), inward);
    const door = hit('suites', point(1.9), inward);
    expect(pane.distance - foot.distance).toBeCloseTo(0.09, 2);
    expect(pane.distance - cap.distance).toBeCloseTo(0.068, 2);
    expect(door.distance - pane.distance).toBeCloseTo(1.82, 2);
    const standing = point(1.3, -0.92);
    expect(hit('enamel', standing, new Vector3(0, -1, 0)).point.y).toBeCloseTo(floor, 3);
    const width = [-1, 1].reduce((w, sign) => {
      const across = radial(angle + (sign * Math.PI) / 2, 1, 0);
      return w + hit('enamel', standing, across).distance;
    }, 0);
    expect(width).toBeGreaterThan(3.5);
    expect(width).toBeLessThan(3.9);
  }

  const poolAngle = Math.PI + Math.PI / (64 * 24);
  const acrossPool = new Raycaster(radial(poolAngle, 1099, -4.25), radial(poolAngle, 1, 0), 0, 21);
  const glazing = exterior.getObjectsByProperty('name', 'Corona · pressure glazing');
  const panes = acrossPool.intersectObjects(glazing);
  expect(panes).toHaveLength(2);
  expect(panes[0]!.distance).toBeGreaterThan(1);
  expect(panes[1]!.distance - panes[0]!.distance).toBeGreaterThan(14);
});

function section(
  angle: number,
  radius: number,
  direction: number,
  offset: number,
  ...skins: string[]
) {
  const parts = skins.flatMap((skin) => exterior.getObjectsByProperty('name', 'Corona · ' + skin));
  return (height: number) => {
    const eye = radial(angle, radius, height, offset);
    const ray = new Raycaster(eye, radial(angle, direction, 0), 0, 32);
    return ray.intersectObjects(parts);
  };
}

const ceramic = 'porcelain fairings';
const sides = [1, -1] as const;

it('keeps the Corona lift shafts and departure backing inside the fairings', () => {
  for (const direction of sides) {
    const r = direction > 0 ? 1095 : 1610;
    const shaft = section((3.5 * Math.PI) / 32, r, direction, 7.2, ceramic, 'titanium');
    for (const y of [-56.8, -50.01, -49.99, -46, -42.1]) {
      const [shell, core] = shaft(y);
      expect(shell?.object.name).toBe('Corona · porcelain fairings');
      expect(core?.object.name).toBe('Corona · titanium');
      expect(core!.distance - shell!.distance).toBeGreaterThan(1.4);
    }
  }
  for (const angle of [0, Math.PI / 4]) {
    const socket = section(angle, 1095, 1, 1.17, ceramic, 'thermal lining');
    const [cover, seal] = socket(-2);
    expect(cover?.distance).toBeCloseTo(5, 3);
    expect(seal?.object.name).toBe('Corona · thermal lining');
    expect(seal!.distance - cover!.distance).toBeGreaterThan(1.4);
  }
});

it('closes the Corona cabin and gallery edges with a single surface on each side of a seam', () => {
  for (const direction of sides) {
    const plinth = section(
      (16.5 * Math.PI) / 32,
      direction > 0 ? 1124 : 1570,
      direction,
      1.13,
      ceramic,
      'enamel',
    );
    expect(plinth(23.38).map((h) => h.object.name)).toEqual(['Corona · porcelain fairings']);
    const strip = section(
      (12 * Math.PI) / 64,
      direction > 0 ? 1095 : 1610,
      direction,
      1.37,
      ceramic,
      'glazing',
    );
    for (const y of [-7.51, -7.43, 7.12, 7.2]) {
      const pane = y > -7.47 && y < 7.16;
      expect(strip(y).map((h) => h.object.name)).toEqual([
        pane ? 'Corona · glazing' : 'Corona · porcelain fairings',
      ]);
    }
  }
  const gallery = section((1.4 * Math.PI) / 80, 1576, -1, 0.4, 'titanium', 'enamel');
  for (const y of [-39.92, -43.87]) {
    expect(gallery(y + 0.03).map((h) => h.object.name)).toEqual(['Corona · titanium']);
    expect(gallery(y - 0.02).map((h) => h.object.name)).toEqual(['Corona · enamel']);
  }
  const lift = section((2 * Math.PI) / 80 + 0.006, 1576, -1, 0.4, 'glazing', 'titanium');
  expect(lift(-39.79).map((h) => h.object.name)).toEqual(['Corona · glazing']);
});

it('joins the Corona restaurant, pool and raised pool to the same hull profile', () => {
  for (const index of [5, 6, 63]) {
    const rim = section((index * Math.PI) / 64, 1095, 1, 1.17, ceramic, 'enamel', 'titanium');
    for (const [height, skin] of [
      [-10.05, ceramic],
      [-9.95, 'enamel'],
      [8.12, 'titanium'],
      [8.33, 'enamel'],
      [8.45, ceramic],
    ] as const) {
      expect(rim(height).map((h) => h.object.name)).toEqual(['Corona · ' + skin]);
    }
  }
});
