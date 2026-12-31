import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  DoubleSide,
  Group,
  MeshBasicMaterial,
  Raycaster,
  Vector2,
  Vector3,
  type Mesh,
} from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { grain as cabinGrain } from '@/plugins/sdk/deck/grain';
import { suiteGrain } from '@/plugins/builtin/skypark/suite-grain';
import { spectacles } from '@/plugins/builtin/skypark/suite-spectacles';
import { recliner } from '@/plugins/builtin/skypark/suite-recliner';
import { trolley } from '@/plugins/builtin/skypark/suite-trolley';
import { cushion as benchPad } from '@/plugins/builtin/skypark/suite-bench';
import { instrumentCase } from '@/plugins/builtin/skypark/suite-fieldcase';
import { Joinery } from '@/plugins/builtin/skypark/suite-kit';
import { berth } from '@/plugins/builtin/skypark/suite-berth';
import { cabinetDoor, doorHinge } from '@/plugins/builtin/skypark/suite-hardware';
import { chartDrawer, chartDrawers } from '@/plugins/builtin/skypark/suite-survey';
import {
  collection,
  chaise,
  breakfast,
  seatDrawer,
} from '@/plugins/builtin/skypark/suite-collection';
import { writingDesk } from '@/plugins/builtin/skypark/suite-desk';
import { atlasAngle, atlasCenter, spread } from '@/plugins/builtin/skypark/suite-atlas';
import { linenColors } from '@/plugins/builtin/skypark/suite-weave';
import { bedding } from '@/plugins/builtin/skypark/suite-linen';
import { rug } from '@/plugins/builtin/skypark/suite-rug';
import { luggage, plate, bagAngle } from '@/plugins/builtin/skypark/suite-luggage';
import {
  breakfastTable,
  nursery,
  readingChair,
  fieldCase,
  sideTable,
  readingLamps,
  suites,
  rugZ,
  writingHeight,
  chartStack,
  scopeBase,
  chairBase,
} from '@/plugins/builtin/skypark/suite-plan';
import {
  opticalElements,
  scopeAxis,
  scopePoint,
  spyglass,
} from '@/plugins/builtin/skypark/suite-scope';
import { shell } from '@/plugins/builtin/skypark/suite-shell';
import { suiteWalk } from '@/plugins/builtin/skypark/suite-walk';
import { decodeLinen } from '@/plugins/sdk/deck/linen';

function setup() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const group = new Group();
  const material = bag.track(new MeshBasicMaterial());
  return { bag, group, material };
}

function fitting(build: (k: Joinery) => void): Mesh {
  const { bag, group, material } = setup();
  const k = new Joinery();
  build(k);
  const mesh = k.bake({ bag }, group, material, 'fittings')!;
  expect(group.children).toHaveLength(1);
  return mesh;
}

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'keeps the %s sightline and doorway clear while closing the gaps below the window and wall panels',
  (id) => {
    const mesh = fitting((k) => shell(k, suites[id]));
    const cast = (x: number, y: number, direction: number) =>
      new Raycaster(
        new Vector3(x, y, direction * 2.52),
        new Vector3(0, 0, direction),
      ).intersectObject(mesh)[0];
    for (const y of [1.572, 2.7]) expect(cast(0, y, -1)?.point).toBeUndefined();
    expect(cast(0, 0.01, 1)?.point).toBeUndefined();
    expect(cast(0, 0.01, -1)!.point.z).toBeGreaterThan(-2.925);
    for (const side of [-1, 1]) {
      expect(cast(side * 1.85, 0.01, 1)!.point.z).toBeLessThan(2.94);
      if (id === 'nadir') continue;
      const drape = cast(side * 2.95, 1.25, -1)!;
      expect(drape.point.z).toBeGreaterThan(-2.923);
      expect(drape.point.z).toBeLessThan(-2.8);
      expect(mesh.geometry.getAttribute('coat').getZ(drape.face!.a)).toBe(4);
    }
  },
);

it('aims the two reading lamp diffusers at the bed from their lighting positions', () => {
  const mesh = fitting((k) => berth(k, suites.corona));
  const axis = new Vector3(0, 0.84, 0.543).normalize();
  expect(readingLamps).toHaveLength(2);
  for (const lamp of readingLamps) {
    const origin = new Vector3(...lamp).addScaledVector(axis, -0.4);
    const hit = new Raycaster(origin, axis).intersectObject(mesh)[0]!;
    expect(hit.point.distanceTo(new Vector3(...lamp))).toBeLessThan(0.008);
    expect(hit.face!.normal.dot(axis)).toBeLessThan(-0.995);
    expect(mesh.geometry.getAttribute('coat').getW(hit.face!.a)).toBeGreaterThan(1);
  }
});

it('supports the open atlas across the seat without cutting through its cover', () => {
  const bench = fitting((k) => collection(k, suites['sky-gate']));
  const axis = new Vector3(0, -1, 0);
  for (const x of [-0.204, 0, 0.204]) {
    for (const z of [-0.14, 0, 0.14]) {
      const from = new Vector3(x, 0.09, z)
        .applyAxisAngle(new Vector3(0, 1, 0), atlasAngle)
        .add(new Vector3(...atlasCenter));
      const support = new Raycaster(from, axis).intersectObject(bench)[0]!;
      expect(support.point.y).toBeCloseTo(atlasCenter[1], 4);
      expect(support.face!.normal.y).toBeGreaterThan(0.999);
    }
  }
});

it('recesses the main and finder glass inside their rims and in front of the opaque stops', () => {
  const instrument = fitting((k) => spyglass(k, suites.nadir));
  const glass = fitting(opticalElements);
  for (const [sign, h, stop] of [
    [-1, 0, 0.034],
    [1, 0, 0.102],
    [-1, 0.175, 0.031],
    [1, 0.175, 0.031],
  ] as const) {
    const direction = scopeAxis.clone().multiplyScalar(-sign);
    const ray = (offset: number) =>
      new Raycaster(new Vector3(...scopePoint(sign * 0.81, offset, h)), direction);
    const centre = ray(0);
    const rim = ray(stop).intersectObject(instrument)[0]!;
    const lens = centre.intersectObject(glass)[0]!;
    const backing = centre.intersectObject(instrument)[0]!;
    expect(lens.distance - rim.distance).toBeGreaterThan(0.003);
    expect(backing.distance - lens.distance).toBeGreaterThan(0.004);
    expect(lens.face!.normal.dot(direction)).toBeLessThan(-0.997);
  }
});

it('sets the saucer foot, fieldbook and chair on the actual working planes', () => {
  const mesh = fitting((k) => writingDesk(k, suites['sky-gate']));
  const hit = (x: number, z: number) =>
    new Raycaster(new Vector3(x, 1.12, z), new Vector3(0, -1, 0)).intersectObject(mesh)[0]!;
  const top = (x: number, z: number) => hit(x, z).point.y;
  expect(top(2.66, -0.57)).toBeCloseTo(0.796, 4);
  expect(top(2.862, 0.633)).toBeCloseTo(0.8712, 4);
  expect(top(2.862, 0.71)).toBeGreaterThan(0.807);
  expect(top(2.719, 0.164)).toBeCloseTo(0.822, 4);
  const veneer = mesh.geometry.getAttribute('color');
  const lit = (x: number, z: number) => veneer.getX(hit(x, z).face!.a);
  for (const z of [-0.12, 0.361, 1.025]) {
    expect(top(2.719, z)).toBeCloseTo(0.796, 4);
    expect(lit(2.719, z)).toBeCloseTo(lit(2.66, -0.57), 2);
  }
  expect(top(1.95, 0.24)).toBeCloseTo(0.513, 3);
  const back = new Raycaster(new Vector3(1, 0.9, 0.24), new Vector3(1, 0, 0)).intersectObject(mesh);
  expect(back[0]!.point.x).toBeGreaterThan(1.546);
  expect(back[0]!.point.x).toBeLessThan(1.62);
  expect(mesh.geometry.getIndex()!.count / 3).toBeLessThan(65000);
});

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'fits an adult double mattress ahead of the %s headboard and leaves the foot aisle clear',
  (id) => {
    const bed = fitting((k) => berth(k, suites[id]));
    const cast = (x: number, y: number, z: number, dx: number, dz: number) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(dx, 0, dz)).intersectObject(bed)[0]!.point;
    const near = cast(-1, 0.46, 0.1, -1, 0).x;
    const far = cast(-3.37, 0.46, 0.1, 1, 0).x;
    expect(near - far).toBeCloseTo(1.455, 3);
    for (const x of [-2.79, -2.2]) {
      const foot = cast(x, 0.46, -1.3, 0, 1).z;
      const head = cast(x, 0.84, 0.8, 0, 1).z;
      expect(head - foot).toBeCloseTo(2.096, 3);
    }
    const walk = suiteWalk(id);
    const stop = (direction: number) => {
      walk.place(-2.38, -1.28);
      walk.advance(1, new Vector2(0, direction * 2), 0);
      return walk.foot.y;
    };
    expect(stop(-1) - stop(1)).toBeGreaterThan(0.94);
    const start = new Vector2(-1.172, -0.866);
    const seat = new Vector2(-2.3, -1.5);
    for (const [from, to] of [
      [start, seat],
      [seat, start],
    ] as const) {
      walk.place(from.x, from.y);
      walk.advance(1, new Vector2(to.x - from.x, from.y - to.y), 0);
      walk.advance(0.25, new Vector2(), 0);
      expect(walk.foot.distanceTo(to)).toBeLessThan(0.035);
    }
  },
);

it('stops at the actual breakfast table rim between the sunroom bed and the window seat', () => {
  const mesh = fitting((k) => collection(k, suites.corona));
  const { z } = breakfastTable;
  const ray = new Raycaster(new Vector3(0, 0.729, z), new Vector3(-1, 0, 0));
  const edge = ray.intersectObject(mesh)[0]!.point.x;
  const walk = suiteWalk('corona');
  walk.place(0, z);
  walk.advance(1, new Vector2(-2, 0), 0);
  expect(walk.foot.x - edge).toBeCloseTo(0.238, 3);
});

function linenPanels() {
  const bytes = gunzipSync(readFileSync('src/plugins/sdk/deck/linen.bin'));
  return decodeLinen(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2))!;
}

it('presses the wool lining to the cotton along the top, rolled edge and descending side', () => {
  const { bag, group, material } = setup();
  const panels = linenPanels();
  const raw = panels[1]!.xyz.slice();
  material.side = DoubleSide;
  const mesh = bedding({ bag, id: 'corona' }, panels, group, material);
  const coat = mesh.geometry.getAttribute('coat');
  const { wool, cotton } = linenColors('corona');
  const ray = new Raycaster();
  function gap(x: number, y: number, z: number, side: boolean) {
    ray.ray.origin.set(x, y, z);
    ray.ray.direction.set(side ? -1 : 0, side ? 0 : -1, 0);
    const hits = ray.intersectObject(mesh, false);
    const [face, inside, duvet] = hits.slice(0, 3);
    expect(coat.getW(face!.face!.a)).toBe(wool[4]);
    expect(coat.getW(inside!.face!.a)).toBe(0);
    expect(coat.getW(duvet!.face!.a)).toBe(cotton[4]);
    return duvet!.distance - inside!.distance;
  }
  for (const x of [-3.107, -2.958, -2.341, -1.863, -1.776, -1.73]) {
    for (const z of [-0.527, -0.505, -0.107]) {
      const air = gap(x, 1, z, false);
      expect(air).toBeGreaterThan(0);
      expect(air).toBeLessThan(0.006);
    }
  }
  for (const y of [0.572, 0.534, 0.504, 0.472]) {
    const air = gap(-1.18, y, -0.514, true);
    expect(air).toBeGreaterThan(0);
    expect(air).toBeLessThan(0.006);
  }
  expect(panels[1]!.xyz).toEqual(raw);
});

it('keeps the folded cotton hem free of spikes without disturbing the shared simulated linen', () => {
  const { bag, group, material } = setup();
  const panels = linenPanels();
  const { n, m, xyz } = panels[0]!;
  const original = xyz.slice();
  const mesh = bedding({ bag, id: 'corona' }, panels, group, material);
  const { geometry } = mesh;
  const p = geometry.getAttribute('position');
  const coat = geometry.getAttribute('coat');
  const cotton = linenColors('corona').cotton[4];
  const face: Vector3[] = [];
  for (let i = 0; i < p.count; i++) {
    if (coat.getW(i) === cotton) face.push(new Vector3().fromBufferAttribute(p, i));
  }
  expect(face).toHaveLength(n * m);
  expect(xyz).toEqual(original);
  let peak = 0;
  const midpoint = new Vector3();
  for (const [i, v] of face.entries()) {
    if (v.y > 0.599) continue;
    for (const step of [1, m]) {
      if (i < step || i + step >= face.length) continue;
      if (step === 1 && (i % m === 0 || i % m === m - 1)) continue;
      midpoint.lerpVectors(face[i - step]!, face[i + step]!, 0.5);
      peak = Math.max(peak, v.distanceTo(midpoint));
    }
  }
  expect(peak).toBeLessThan(0.011);
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, 1));
  for (const x of [-1.783, -1.781, -1.779]) {
    for (const y of [0.412, 0.414, 0.416]) {
      ray.ray.origin.set(x, y, -1.1);
      const hit = ray.intersectObject(mesh, false)[0]!;
      expect(coat.getW(hit.face!.a)).toBe(cotton);
    }
  }
});

it('seats both pillows on the mattress and keeps the walker clear of the overhanging hems', () => {
  const { bag, group, material } = setup();
  const bed = fitting((k) => berth(k, suites.corona));
  const panels = linenPanels();
  const held = panels[3]!.xyz.slice();
  const mesh = bedding({ bag, id: 'corona' }, panels, group, material);
  const p = mesh.geometry.getAttribute('position');
  const color = mesh.geometry.getAttribute('color');
  expect(color.count).toBe(p.count);
  expect(group.children).toHaveLength(1);
  for (const side of [-1, 1]) {
    let low = 1,
      high = 0,
      last = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) < 0.894 || (p.getX(i) + 2.482) * side < 0) continue;
      low = Math.min(low, p.getY(i));
      high = Math.max(high, p.getY(i));
      last = Math.max(last, p.getZ(i));
    }
    expect(low).toBeGreaterThanOrEqual(0.5685);
    expect(low).toBeLessThan(0.575);
    expect(high).toBeGreaterThan(0.718);
    expect(high - low).toBeLessThan(0.18);
    expect(last).toBeLessThan(1.419);
    for (const z of [1.03, 1.13, 1.23, 1.28]) {
      const x = -2.482 + side * 0.35;
      const up = new Raycaster(new Vector3(x, 0.51, z), new Vector3(0, 1, 0));
      const down = new Raycaster(new Vector3(x, 0.86, z), new Vector3(0, -1, 0));
      const gap = up.intersectObject(mesh)[0]!.point.y - down.intersectObject(bed)[0]!.point.y;
      expect(gap).toBeGreaterThanOrEqual(-0.0001);
      expect(gap).toBeLessThan(0.001);
    }
  }
  const walk = suiteWalk('corona');
  walk.place(-0.61, -0.225);
  walk.advance(1, new Vector2(-2, 0), 0);
  const sideStop = walk.foot.x;
  walk.place(-2.38, -1.28);
  walk.advance(1, new Vector2(0, -2), 0);
  const bounds = new Box3(),
    cushion = new Box3(),
    vertex = new Vector3();
  for (let i = 0; i < p.count; i++) {
    vertex.fromBufferAttribute(p, i);
    (vertex.z < -2 ? cushion : bounds).expandByPoint(vertex);
  }
  expect(cushion.min.y).toBeCloseTo(0.579, 3);
  expect(cushion.min.z).toBeGreaterThan(-2.83);
  expect(cushion.max.x).toBeLessThan(-2.15);
  for (const distance of [sideStop - bounds.max.x, bounds.min.z - walk.foot.y]) {
    expect(distance).toBeGreaterThanOrEqual(0.238);
    expect(distance).toBeLessThan(0.25);
  }
  expect(panels[3]!.xyz).toEqual(held);
});

it('keeps the hinges, nose pads and both folded temples above the curved page', () => {
  const page = fitting((k) => k.add([0xffffff, 1, 0], spread()));
  const rims = fitting(spectacles);
  const p = rims.geometry.getAttribute('position');
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  const contact = new Box3();
  const axis = new Vector3(0, 1, 0);
  const origin = new Vector3(...atlasCenter);
  let clearance = Infinity;
  for (let i = 0; i < p.count; i++) {
    const at = ray.ray.origin.fromBufferAttribute(p, i);
    at.y += 0.04;
    const gap = ray.intersectObject(page)[0]!.distance - 0.04;
    clearance = Math.min(clearance, gap);
    if (gap < 0.0001) contact.expandByPoint(at.sub(origin).applyAxisAngle(axis, -atlasAngle));
  }
  expect(clearance).toBeGreaterThan(-0.00003);
  const footprint = contact.getSize(new Vector3());
  expect(footprint.x).toBeGreaterThan(0.116);
  expect(footprint.z).toBeGreaterThan(0.043);
  const level = (x: number) => {
    ray.ray.origin.set(x, 0.065, 0).applyAxisAngle(axis, atlasAngle).add(origin);
    return ray.intersectObject(page)[0]!.point.y;
  };
  for (const side of [-1, 1]) {
    const crest = level(side * 0.031);
    expect(crest - level(side * 0.001)).toBeGreaterThan(0.008);
    expect(crest - level(side * 0.19)).toBeGreaterThan(0.006);
  }
  expect(level(0.19) - level(-0.19)).toBeGreaterThan(0.003);
});

it('follows the long grain over both vertical and horizontal veneered faces', () => {
  const stock = suites.corona.wood;
  for (const vertical of [true, false]) {
    const panel = fitting((k) =>
      k.block(stock, [0, 0, 0], vertical ? [0.052, 1.44, 0.172] : [0.052, 0.172, 1.44], 0.012),
    );
    const grain = (p: number) =>
      new Raycaster(
        new Vector3(-0.089, vertical ? p : 0.029, vertical ? 0.029 : p),
        new Vector3(1, 0, 0),
      ).intersectObject(panel)[0]!.uv!;
    const change = grain(0.31).sub(grain(-0.31));
    expect(change.x).toBeCloseTo(0.62 / 1.46, 5);
    expect(change.y).toBeCloseTo(0, 5);
  }
});

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'binds the %s rug below the pile with a shallow depression along the walking path',
  (id) => {
    const carpet = fitting((k) => rug(k, suites[id]));
    const width = id === 'corona' ? 1.419 : 1.22;
    const height = (x: number) =>
      new Raycaster(new Vector3(x, 0.11, rugZ + 0.001), new Vector3(0, -1, 0)).intersectObject(
        carpet,
      )[0]?.point.y;
    const pile = height(width - 0.03)!;
    expect(pile).toBeGreaterThan(0.016);
    expect(pile - height(width - 0.012)!).toBeGreaterThan(0.003);
    expect(height(width + 0.002)).toBeUndefined();
    expect(height(0)).toBeLessThan(pile);
  },
);

it('allows fingers under the drawer pull but anchors its two standoffs in the drawer face', () => {
  const desk = fitting((k) => writingDesk(k, suites.corona));
  const z = 0.23 - 0.849;
  const from = new Vector3(2.518, 0.469, z + 0.0001);
  const hit = (d: number) => new Raycaster(from, new Vector3(d, 0, 0)).intersectObject(desk)[0]!;
  const face = hit(1).point.x,
    handle = hit(-1).point.x;
  expect(face - handle).toBeCloseTo(0.0287, 4);
  const probe = (distance: number) =>
    new Raycaster(
      new Vector3(from.x, 0.5, z + distance),
      new Vector3(0, -1, 0),
      0,
      0.06,
    ).intersectObject(desk);
  expect(probe(0)).toHaveLength(0);
  for (const d of [-0.083, 0.083]) expect(probe(d).length).toBeGreaterThan(0);
});

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'turns the %s luggage plate with the case and leaves clearance under the leather grip',
  (id) => {
    const bag = fitting((k) => luggage(k, id));
    const start = new Vector3(...plate(id));
    const normal = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), bagAngle(id));
    const plaque = new Raycaster(start, normal).intersectObject(bag)[0]!;
    expect(plaque.distance).toBeCloseTo(0.001, 5);
    expect(plaque.face!.normal.dot(normal)).toBeLessThan(-0.999);
    const clearance = (y: number) =>
      new Raycaster(new Vector3(2.92, 1.243, 2.209), new Vector3(0, y, 0)).intersectObject(bag)[0]!
        .distance;
    expect(clearance(1) + clearance(-1)).toBeGreaterThan(0.05);
  },
);

it('packs the leather relief and rug pile into existing layers without touching the other finishes', () => {
  const { bag } = setup();
  const atlas = cabinGrain({ bag });
  const { width, height, depth } = atlas.image;
  const bytes = width * height * 4;
  const data = atlas.image.data!;
  const original = data.slice();
  expect(suiteGrain(atlas)).toBe(atlas);
  expect(atlas.image.data).toBe(data);
  for (let layer = 0; layer < depth; layer++) {
    const pixels = data.subarray(layer * bytes, (layer + 1) * bytes);
    const changed = pixels.some((value, i) => value !== original[layer * bytes + i]);
    expect(changed).toBe(layer === 2 || layer === 6);
  }
});

it.each(['sky-gate', 'corona'] as const)(
  'leaves clearance for the whole swing of both %s doors including the vertical pulls',
  (id) => {
    const s = suites[id];
    const bench = new Box3().setFromObject(
      fitting((k) => chaise(k, s)),
      true,
    );
    const position = new Vector3();
    const axis = new Vector3(0, 1, 0);
    for (const side of [-1, 1]) {
      const { x, z } = doorHinge(s, side);
      const pivot = new Vector3(x, 0, z);
      const door = fitting((k) => cabinetDoor(k, s, side));
      const p = door.geometry.getAttribute('position');
      const swept = new Box3();
      for (let step = 0; step <= 30; step++) {
        const angle = (-side * step * Math.PI) / 60;
        for (let i = 0; i < p.count; i++) {
          position.fromBufferAttribute(p, i).sub(pivot).applyAxisAngle(axis, angle).add(pivot);
          swept.expandByPoint(position);
        }
      }
      expect(swept.max.x - x).toBeGreaterThan(0.49);
      expect(swept.min.z - bench.max.z).toBeGreaterThan(0.05);
      expect(swept.max.z).toBeLessThan(-0.91);
    }
  },
);

it('lets every Nadir chart drawer extend into the aisle with at least 10 cm to the window-seat pulls', () => {
  const s = suites.nadir;
  const bench = new Box3().setFromObject(
    fitting((k) => chaise(k, s)),
    true,
  );
  const travel = new Vector3(0.4, 0, 0);
  for (let i = 0; i < chartDrawers.labels.length; i++) {
    const drawer = fitting((k) => chartDrawer(k, s, i));
    const closed = new Box3().setFromObject(drawer, true);
    expect(closed.max.x - closed.min.x).toBeGreaterThan(0.09);
    expect(closed.max.z - closed.min.z).toBeGreaterThan(1);
    const sweep = closed.clone().union(closed.clone().translate(travel));
    expect(sweep.intersectsBox(bench)).toBe(false);
    expect(sweep.min.z - bench.max.z).toBeGreaterThan(0.1);
    expect(sweep.max.z).toBeLessThan(-0.91);
  }
});

it.each(['sky-gate', 'corona', 'nadir'] as const)(
  'lets each %s seat drawer slide past the adjacent cabinet and any table leg',
  (id) => {
    const s = suites[id];
    const closed = new Box3().setFromObject(
      fitting((k) => {
        if (id === 'nadir') {
          for (let i = 0; i < chartDrawers.labels.length; i++) chartDrawer(k, s, i);
        } else {
          for (const side of [-1, 1]) cabinetDoor(k, s, side);
        }
      }),
      true,
    );
    const post = new Box3();
    const v = new Vector3();
    if (id === 'corona') {
      const p = fitting((k) => breakfast(k, s)).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        if (v.y < 0.6) post.expandByPoint(v);
      }
    }
    expect(post.isEmpty()).toBe(id !== 'corona');
    for (let i = 0; i < 3; i++) {
      const box = new Box3().setFromObject(
        fitting((k) => seatDrawer(k, s, i)),
        true,
      );
      box.max.z += 0.45;
      expect(box.max.y).toBeLessThan(0.4);
      expect(box.min.x - closed.max.x).toBeGreaterThan(0.03);
      expect(box.expandByScalar(0.05).intersectsBox(post)).toBe(false);
    }
  },
);

it('anchors the wear masks to the three finished work surfaces and clear floor patches', () => {
  const down = new Vector3(0, -1, 0);
  const hit = (mesh: Mesh, x: number, y: number, z: number, axis = down) =>
    new Raycaster(new Vector3(x, y, z), axis).intersectObject(mesh)[0]!.point;
  const tea = fitting((k) => breakfast(k, suites.corona));
  const { x, z, top } = breakfastTable;
  expect(hit(tea, x + 0.069, 1.06, z + 0.221).y).toBeCloseTo(top, 5);
  const desk = fitting((k) => writingDesk(k, suites['sky-gate']));
  expect(hit(desk, 2.503, 1.06, 0.301).y).toBeCloseTo(writingHeight, 5);
  const drawer = fitting((k) => chartDrawer(k, suites.nadir, 3));
  const row = chartStack.first + chartStack.pitch * 3;
  for (const d of [-1, 1]) {
    const u = chartDrawers.z + d * chartStack.offset;
    const p = hit(drawer, -2.741, row - 0.027, u, new Vector3(-1, 0, 0));
    expect(p.x).toBeCloseTo(chartStack.front, 5);
  }
  const angle = scopeBase.yaw;
  const scopeX = scopeBase.x + Math.sin(angle) * scopeBase.radius;
  const scopeZ = scopeBase.z + Math.cos(angle) * scopeBase.radius;
  for (const [id, u, v] of [
    ['nadir', scopeX - 0.081, scopeZ + 0.053],
    ['corona', 0.544, 2.691],
    ['sky-gate', chairBase.x - 0.437, chairBase.z + 0.021],
  ] as const) {
    const floor = fitting((k) => shell(k, suites[id]));
    expect(hit(floor, u, 0.07, v).y).toBeCloseTo(0, 5);
  }
});

function roomPoint(frame: { x: number; z: number; yaw: number }, x: number, y: number, z: number) {
  const c = Math.cos(frame.yaw),
    s = Math.sin(frame.yaw);
  return new Vector3(frame.x + c * x + s * z, y, frame.z - s * x + c * z);
}

it.each(['sky-gate', 'corona'] as const)(
  'grounds the %s reading chair or cart on four feet outside the window aisle',
  (id) => {
    const frame = id === 'sky-gate' ? readingChair : nursery;
    const mesh = fitting((k) => (id === 'sky-gate' ? recliner(k, suites[id]) : trolley(k)));
    const stations = mesh.geometry.getAttribute('position');
    let nearest = Infinity,
      gap = Infinity;
    for (let i = 0; i < stations.count; i++) {
      const x = stations.getX(i),
        z = stations.getZ(i);
      nearest = Math.min(nearest, Math.hypot(x - 0.947, z + 1.88));
      const space =
        id === 'sky-gate'
          ? Math.hypot(x - sideTable.x, z - sideTable.z) - sideTable.radius
          : 2.502 - x;
      gap = Math.min(gap, space);
    }
    expect(nearest).toBeGreaterThan(0.238);
    expect(gap).toBeGreaterThan(0.04);
    for (const lateral of [-1, 1]) {
      for (const radial of [-1, 1]) {
        const start = roomPoint(frame, lateral * frame.feetX, -0.1, radial * frame.feetZ);
        const hit = new Raycaster(start, new Vector3(0, 1, 0)).intersectObject(mesh)[0];
        expect(hit?.point.y).toBeCloseTo(0, 3);
      }
    }
  },
);

it('supports the observing kit on the pressed seat, with room to close the lid over all three oculars', () => {
  const base = fitting((k) => benchPad(k, suites.nadir, false));
  const kit = fitting(instrumentCase);
  const down = new Vector3(0, -1, 0);
  for (const lateral of [-1, 1]) {
    for (const radial of [-1, 1]) {
      const start = roomPoint(
        fieldCase,
        lateral * (fieldCase.width / 2 - 0.014),
        1,
        radial * (fieldCase.depth / 2 - 0.014),
      );
      const top = new Raycaster(start, down).intersectObject(base)[0]!;
      const underside = new Raycaster(start.setY(0.5), new Vector3(0, 1, 0)).intersectObject(
        kit,
      )[0]!;
      expect(top.point.y).toBeCloseTo(underside.point.y, 4);
    }
  }
  for (const u of [-0.23, -0.098, 0.041]) {
    const origin = roomPoint(fieldCase, u, 1, 0.004);
    const objective = new Raycaster(origin, down).intersectObject(kit)[0]!;
    const top = objective.point.y - fieldCase.y;
    expect(top).toBeGreaterThan(0.12);
    expect(top).toBeLessThan(0.138);
  }
  const { bag, group, material } = setup();
  const cloth = bedding({ id: 'nadir', bag }, linenPanels(), group, material);
  const positions = cloth.geometry.getAttribute('position');
  let cushionEdge = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    if (positions.getZ(i) < -2.15) cushionEdge = Math.max(cushionEdge, positions.getX(i));
  }
  kit.geometry.computeBoundingBox();
  expect(kit.geometry.boundingBox!.min.x - cushionEdge).toBeGreaterThan(0.003);
});
