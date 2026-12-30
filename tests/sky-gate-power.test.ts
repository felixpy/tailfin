import { DisposableBag } from '@engine/core/disposable';
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { cabins, storey } from '@/plugins/builtin/skypark/sky-gate-cabins';
import { buildCrown } from '@/plugins/builtin/skypark/sky-gate-crown';
import { buildHull, livery, section } from '@/plugins/builtin/skypark/sky-gate-hull';
import { dorsal } from '@/plugins/builtin/skypark/sky-gate-longeron';
import {
  auxiliaries,
  auxiliaryFan,
  outriggers,
} from '@/plugins/builtin/skypark/sky-gate-outriggers';
import { navigationLight } from '@/plugins/builtin/skypark/sky-gate-prows';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { sponsons } from '@/plugins/builtin/skypark/sky-gate-sponsons';
import { indexStaticRaycasts } from './static-raycasts';
import { drives, propulsors, shaftY, shaftZ } from '@/plugins/builtin/skypark/sky-gate-turbines';
import { waistedX, Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

let frame: Group;
let skin: Group;
let marking: Group;
let roof: Group;
let gallery: Group;
let wing: Group;

beforeAll(() => {
  const bag = new DisposableBag();
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const paint = new Proxy({} as Coatings, { get: () => material });
  const make = (build: (w: Works) => void) => {
    const w = new Works('hull');
    build(w);
    const model = w.finish({ bag } as ShipContext, paint);
    model.updateMatrixWorld();
    indexStaticRaycasts(model);
    return model;
  };
  skin = make(buildHull);
  wing = make(sponsons);
  gallery = make((w) => {
    cabins(w, [0, 82], (z, h, d) => [1980 - d, h, z], {
      height: 221 * 0.29 - 14.5,
      lobby: true,
      flip: false,
      offset: 11,
    });
  });
  roof = make((w) => w.stern(buildCrown));
  marking = make((w) => livery(w, 1));
  frame = make((w) => {
    dorsal(w);
    outriggers(w);
    propulsors(w);
    navigationLight(w, 1, -3280);
  });
  return () => bag.dispose();
});

it('keeps one full room per balcony between the street lobby and penthouse', () => {
  const rail = gallery.children.find(
    (o): o is Mesh => o instanceof Mesh && o.name.endsWith('crystal'),
  );
  const panes = gallery.children.find((o) => o.name.endsWith('rooms'));
  if (!rail || !panes) throw Error('Missing balcony or cabin wall');
  const p = rail.geometry.getAttribute('position');
  const levels = Array.from(new Set(Array.from({ length: p.count }, (_, i) => p.getY(i)))).toSorted(
    (a, b) => a - b,
  );
  expect(levels.length).toBe(16);
  expect(levels[0]).toBeCloseTo(7.8, 3);
  for (let i = 0; i < levels.length; i += 2) {
    const floor = levels[i]!;
    expect(levels[i + 1]! - floor).toBeCloseTo(1.11, 3);
    expect(floor - (levels[i - 2] ?? 0)).toBeGreaterThan(4.75);
    const ray = new Raycaster(new Vector3(724, floor + 0.0005, 15), new Vector3(1, 0, 0), 0, 10);
    const pane = ray.intersectObject(panes)[0]!;
    const cell = (pane.uv!.y * 912) / storey;
    expect(cell).toBeCloseTo(Math.round(cell), 3);
  }
});

it('keeps the curved return fair where the low berths meet the pressure hull', () => {
  for (const y of [466, 495, 518]) {
    const samples = [-1246, -1201, 2353, 2369, 2379, 2383, 2391].map((z) => {
      const ray = new Raycaster(new Vector3(455, y, z), new Vector3(1, 0, 0), 0, 85);
      const hit = ray.intersectObject(roof)[0]!;
      expect(hit.object.name).toMatch(/plate$/);
      return hit.distance;
    });
    expect(Math.max(...samples) - Math.min(...samples)).toBeLessThan(0.005);
  }
});

it('keeps the full swept intake disc clear on both auxiliary compressor stations', () => {
  for (const [x, y, z, r] of auxiliaries) {
    for (const dz of [-0.18, -0.1, 0, 0.08]) {
      const hub = new Vector3(spanX(x), y, z + r * (auxiliaryFan.station + dz));
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * i) / 4;
        const ray = new Raycaster(hub, new Vector3(Math.cos(a), Math.sin(a), 0), 0.32 * r, r);
        const hit = ray.intersectObject(frame)[0]!;
        expect(hit.distance / r).toBeGreaterThan(auxiliaryFan.radius);
        expect(hit.distance / r).toBeLessThan(auxiliaryFan.radius + 0.025);
      }
    }
  }
});

it('keeps the central lightwell inside its track on the full cambered span', () => {
  for (const z of [-3701, -1859, -114, 1150, 2310, 3812]) {
    const ray = new Raycaster(new Vector3(spanX(2351) + 4.5, 950, z), new Vector3(0, -1, 0));
    const [glass, bed] = ray.intersectObject(frame);
    expect(glass?.object.name).toMatch(/glass$/);
    expect(bed?.object.name).toMatch(/plate$/);
    expect(bed!.distance - glass!.distance).toBeGreaterThan(3);
    expect(bed!.distance - glass!.distance).toBeLessThan(5);
  }
});

it('keeps pylon roots outside the inlet and the turbine swept disc', () => {
  for (const [x, y, z, r] of auxiliaries) {
    const angle = Math.atan2(-y, 2760 - x);
    for (const d of [-1.4, 0.595, 0.739, 0.91]) {
      const centre = new Vector3(spanX(x), y, z + d * r);
      for (const offset of [-0.26, -0.13, 0, 0.13, 0.26]) {
        const a = angle + offset;
        const ray = new Raycaster(centre, new Vector3(Math.cos(a), Math.sin(a), 0), 0.4 * r, r);
        const hit = ray.intersectObject(frame)[0]!;
        expect(hit.object.name).toMatch(/alloy$/);
        expect(hit.distance / r).toBeGreaterThan(d < 0 ? 0.763 : 0.773);
        expect(hit.distance / r).toBeLessThan(0.79);
      }
    }
  }
});

it('carries the high engine through a closed saddle to the metal wing box', () => {
  const [x, y, z, r] = auxiliaries[0];
  for (const offset of [-108, -32, 77]) {
    const at = z + offset;
    const axis = spanX(x) + 22;
    const a = new Vector3(axis, y - r * 0.89, at);
    const down = new Raycaster(a, new Vector3(0, -1, 0), 0, 245);
    const cowl = down.intersectObject(frame)[0]!;
    const [top, base] = down.intersectObject(wing);
    expect(cowl.point.y).toBeGreaterThan(y - r - 1);
    expect(top!.point.y).toBeGreaterThan(176);
    expect(base!.point.y).toBeLessThan(152);
    for (const h of [top!.point.y + 0.08, 203, 238, 281, y - r - 2, cowl.point.y - 0.08]) {
      const origin = new Vector3(axis, h, at);
      for (const sign of h > y - r ? [1] : [-1, 1]) {
        const rib = new Raycaster(origin, new Vector3(sign, 0, 0), 0, 204);
        const side = rib.intersectObject(frame)[0]!;
        expect(side.distance, 'saddle at ' + [offset, h, sign].join(',')).toBeGreaterThan(11);
      }
    }
  }
});

it('connects the suspended engine to the keel through a swept load-bearing section', () => {
  const [x, y, z, r] = auxiliaries[1];
  const axis = spanX(x);
  for (const t of [0.16, 0.29, 0.45, 0.68, 0.86]) {
    const line = new Vector3(axis - 273 + t * 145, -500 - 66 * t, z + 115 * (1 - t));
    for (const sign of [-1, 1]) {
      const rib = new Raycaster(line, new Vector3(0, 0, sign), 0, r * 1.7);
      const side = rib.intersectObject(frame)[0]!;
      expect(side.distance).toBeGreaterThan(20);
      expect(side.point.y).toBeGreaterThan(y);
    }
  }
});

it('carries both intake rails through the vanes and leaves the side channels open', () => {
  const depth = (h: number, z: number) => {
    const datum = spanX(waistedX(section(h)[2], z));
    const ray = new Raycaster(new Vector3(datum, h, z), new Vector3(-1, 0, 0), 0, 430);
    const hit = ray.intersectObject(wing)[0]!;
    expect(hit.object.name).toMatch(/alloy$/);
    return hit.distance;
  };
  for (const station of [-2495, -1957, 1787, 2285, 2784]) {
    const line = (h: number) => station - 0.35 * (h + 558);
    for (const h of [-670, -638, -558, -478, -430]) {
      const seat = depth(h, line(h));
      expect(seat).toBeGreaterThan(45);
      expect(seat).toBeLessThan(104);
    }
    for (const h of [-670, -430]) {
      for (const offset of [-54, 54]) expect(depth(h, line(h) + offset)).toBeGreaterThan(258);
    }
  }
});

it('recesses the upper passenger decks below the shoulder without exposing the cut shell', () => {
  for (const z of [-3519.2, -2371.4, -635.4, 531.8, 1493.7, 2240.4]) {
    const sweep = (h: number) =>
      new Raycaster(new Vector3(2250, h, z), new Vector3(-1, 0, 0), 0, 750).intersectObject(skin);
    for (const h of [286.4, 291.5, 295.95, 328.04, 337.6, 342.75]) {
      expect(sweep(h)[0]?.object.name).toContain('plate');
    }
    for (let i = 0; i < 8; i++) {
      const panel = sweep(296 + 4 * i + 0.74);
      expect(panel[0]?.object.name).toContain('canopy');
      const rail = panel.find((k) => k.object.name.endsWith('crystal'))!;
      const room = panel.find((k) => k.object.name.endsWith('rooms'))!;
      expect(room.distance - rail.distance).toBeCloseTo(1.78, 3);
      expect(room.distance - panel[0]!.distance).toBeCloseTo(
        3.42 - (0.94 * (4 * i + 0.74)) / 32,
        3,
      );
      expect(rail.distance).toBeGreaterThan(panel[0]!.distance);
    }
  }
});

it('leaves each blade tip clear of the stator and its recessed burner ports', () => {
  for (const x of drives) {
    for (const dz of [-25, 0, 32, 60]) {
      const centre = new Vector3(x, shaftY, shaftZ + dz);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const ray = new Raycaster(centre, new Vector3(Math.cos(a), Math.sin(a), 0), 0, 280);
        const hit = ray.intersectObject(frame)[0]!;
        expect(hit.distance).toBeGreaterThan(232);
        expect(hit.distance).toBeLessThan(263);
      }
    }
  }
});

it('flares the splitter roots onto both curved lips of the common duct', () => {
  const x = spanX(2764);
  for (const z of [-4929, -4815, -4703]) {
    const width = (y: number) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(1, 0, 0), 0, 93).intersectObject(skin)[0]!
        .distance;
    const middle = width(-485);
    expect(middle).toBeGreaterThan(13);
    for (const side of [-1, 1]) {
      const floor = new Raycaster(
        new Vector3(x + 83, -483, z),
        new Vector3(0, side, 0),
        0,
        400,
      ).intersectObject(skin)[0]!;
      expect(width(floor.point.y - 8 * side)).toBeGreaterThan(middle * 1.25);
    }
  }
});

it('carries the pressure courses through both shoulders without a UV jump', () => {
  const panel = skin.children.find(
    (m): m is Mesh => m.name === 'Sky Gate • plate' && m instanceof Mesh,
  );
  if (!panel) throw new Error('Missing pressure skin');
  const positions = panel.geometry.getAttribute('position');
  const uv = panel.geometry.getAttribute('uv');
  const samples = new Map<string, [number, number][]>();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = Math.round(positions.getY(i) * 1000) / 1000,
      z = Math.round(positions.getZ(i) * 1000) / 1000;
    if (
      (z !== -4040 && z !== 4110) ||
      x < spanX(2600) ||
      ![-250, -164, -80, 0, 151, 343].includes(y)
    )
      continue;
    const key = y + ',' + z;
    const points = samples.get(key) ?? [];
    points.push([uv.getX(i) * 1248, uv.getY(i) * 912]);
    samples.set(key, points);
  }
  expect(samples.size).toBe(12);
  for (const points of samples.values()) {
    expect(points.length).toBeGreaterThanOrEqual(2);
    for (const [u, v] of points.slice(1)) {
      expect(u).toBeCloseTo(points[0]![0], 3);
      expect(v).toBeCloseTo(points[0]![1], 3);
    }
  }
});

it('keeps the registration above the curved enamel, including between stroke ends', () => {
  const decal = marking.children.find(
    (m): m is Mesh => m.name === 'Sky Gate • plate' && m instanceof Mesh,
  );
  if (!decal) throw new Error('Missing registration');
  const ink = decal.geometry.getAttribute('position');
  const ray = new Raycaster(new Vector3(), new Vector3(-1, 0, 0), 0, 5);
  const nose = skin.getObjectByName('Sky Gate • plate')!;
  const next = new Vector3();
  const index = decal.geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    ray.ray.origin.fromBufferAttribute(ink, index.getX(i));
    ray.ray.origin.add(next.fromBufferAttribute(ink, index.getX(i + 1)));
    ray.ray.origin.add(next.fromBufferAttribute(ink, index.getX(i + 2))).multiplyScalar(1 / 3);
    const surface = ray.intersectObject(nose)[0]!;
    expect(surface.distance).toBeGreaterThan(0.25);
    expect(surface.distance).toBeLessThan(2.7);
  }
});

it('holds each sector of the navigation light on the sloping shell', () => {
  for (let i = 0; i < 48; i++) {
    const angle = ((i + 0.37) * Math.PI) / 24;
    const hit = (rx: number, ry: number) => {
      const y = -119 + ry * Math.sin(angle);
      const origin = new Vector3(spanX(section(y)[2]) + 18, y, -3280 + rx * Math.cos(angle));
      return new Raycaster(origin, new Vector3(-1, 0, 0), 0, 18).intersectObject(frame);
    };
    const [lens, reflector] = hit(32.6, 8.3);
    const [shoe] = hit(60.2, 18.5);
    expect(lens?.object.name).toMatch(/pavilion$/);
    expect(reflector?.object.name).toMatch(/light$/);
    expect(shoe?.object.name).toMatch(/alloy$/);
    expect(lens!.distance).toBeLessThan(reflector!.distance);
    expect(reflector!.distance).toBeLessThan(shoe!.distance);
    expect(shoe!.distance).toBeGreaterThan(16);
  }
});
