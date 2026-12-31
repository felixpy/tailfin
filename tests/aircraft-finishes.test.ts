import { expect, it, onTestFinished } from 'vitest';
import { DisposableBag } from '@engine/core/disposable';
import {
  DoubleSide,
  MeshStandardMaterial,
  Raycaster,
  Vector3,
  type BufferGeometry,
  type Mesh,
  type Object3D,
} from 'three/webgpu';
import { airbusNozzle } from '@/plugins/sdk/jet-heat';
import { isMesh } from '@/aircraft/mesh';
import { prepareCirrusWings } from '@/aircraft/models/sr22t/paint';
import { cabinUv, exitStations, seatPorts } from '@/aircraft/models/a350/ports';
import { portZ } from '@/aircraft/models/a350/passenger-camera';
import { trentSurfaces } from '@/aircraft/models/a350/trent';
import { d18Surfaces } from '@/aircraft/models/an225/powerplant';
import { engineFinishes } from '@/aircraft/models/c17/airframe-finishes';
import { fitStatusDisplays } from '@/aircraft/models/c17/instrument-fit';
import { footwell, rudderPedals } from '@/aircraft/models/a350/flight-deck';
import {
  innerHeight,
  leverPitch,
  outerHeight,
  thrustGrips,
} from '@/aircraft/models/an225/thrust-grips';
import { seatReleaseSleeves } from '@/aircraft/models/an225/window-release';
import { loadTestModel } from './glb';
import { indexStaticRaycasts } from './static-raycasts';

function part(root: Object3D, group: string, material: string) {
  const mesh = root
    .getObjectByName(group)
    ?.children.find(
      (node): node is Mesh<BufferGeometry, MeshStandardMaterial> =>
        isMesh(node) &&
        node.material instanceof MeshStandardMaterial &&
        node.material.name === material,
    );
  if (!mesh) throw Error('No ' + material + ' in ' + group);
  return mesh;
}
function lifetime() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return bag;
}

it('beds both A350 heel pads on the flight deck between the seats and panel', async () => {
  const root = await loadTestModel('a350-1000');
  root.updateMatrixWorld(true);
  const floor = part(root, 'Cockpit', 'Glare');
  const ray = new Raycaster();
  ray.ray.direction.set(0, -1, 0);
  for (const side of [-1, 1])
    for (const x of [-0.215, 0.215])
      for (const z of [-0.185, 0.185]) {
        ray.ray.origin.set(side * footwell.x + x, footwell.y + 0.2, footwell.z + z);
        const hit = ray.intersectObject(floor, false)[0];
        expect(hit?.point.y).toBeCloseTo(footwell.y, 4);
      }
});

it('seats the A350 pedal brackets on the floor and bulkhead with each tread in reach and in sight', async () => {
  const root = await loadTestModel('a350-1000');
  const deck = root.getObjectByName('FlightDeck')!;
  const pedals = rudderPedals(lifetime());
  deck.add(pedals);
  root.updateMatrixWorld(true);
  pedals.computeBoundingBox();
  const bounds = pedals.boundingBox!;
  expect(bounds.min.y).toBeCloseTo(footwell.y, 4);
  const panel = part(root, 'Cockpit', 'Panel');
  const eye = root.getObjectByName('Pilot_Eye_Anchor')!.getWorldPosition(new Vector3());
  const visible = new Set<number>();
  for (const seat of [-1, 1])
    for (const foot of [-1, 1]) {
      const x = seat * footwell.x + (foot * footwell.spacing) / 2;
      const heel = new Vector3(x, footwell.y, footwell.z - seat * foot * footwell.spacing * 0.12);
      const ray = new Raycaster(new Vector3(x, footwell.y + 0.07, heel.z), new Vector3(0, 0, -1));
      expect(ray.intersectObject(panel, false)[0]?.point.z).toBeCloseTo(bounds.min.z, 4);
      const target = new Vector3(x, footwell.y + 0.12, footwell.z - 0.185);
      const origin = eye.clone().setX(Math.abs(eye.x) * seat);
      ray.set(origin, target.sub(origin).normalize());
      const hit = ray.intersectObject(deck)[0]!;
      expect(hit.object === pedals).toBe(true);
      visible.add(hit.instanceId!);
      expect(hit.point.distanceTo(heel)).toBeGreaterThan(0.18);
      expect(hit.point.distanceTo(heel)).toBeLessThan(0.26);
      expect(hit.face!.normal.y).toBeGreaterThan(0.48);
      expect(hit.face!.normal.z).toBeGreaterThan(0.75);
    }
  expect(visible.size).toBe(4);
});

it('keeps An-225 enamel wear on the six barrels below their separate number plates', async () => {
  const root = await loadTestModel('an-225');
  const grips = part(root, 'ThrustLevers', 'Levers');
  const source = grips.material;
  const coating = lifetime().track(thrustGrips(source));
  expect(coating.vertexColors).toBe(source.vertexColors);
  expect(part(root, 'PilotStation', 'Levers').material).toBe(source);
  for (const name of ['Levers', 'Placards']) {
    const p = part(root, 'ThrustLevers', name).geometry.getAttribute('position');
    const reach = new Map<number, number>();
    for (let i = 0; i < p.count; i++) {
      const index = Math.floor(p.getX(i) / leverPitch + 3);
      const center = index === 0 || index === 5 ? outerHeight : innerHeight;
      const radius = Math.hypot(p.getY(i) - center, p.getZ(i));
      reach.set(index, Math.max(reach.get(index) ?? 0, radius));
    }
    expect(reach.size).toBe(6);
    for (const radius of reach.values())
      expect(radius).toBeCloseTo(name === 'Levers' ? 0.044 : 0.0446, 4);
  }
});

it('centres both An-225 release sleeves on the grip without moving the red switches', async () => {
  const root = await loadTestModel('an-225');
  const guard = part(root, 'PilotStation', 'Guard');
  const original = guard.geometry.getAttribute('position');
  seatReleaseSleeves(root, lifetime());
  const updated = guard.geometry.getAttribute('position');
  expect(updated).not.toBe(original);
  for (const side of [-1, 1]) {
    const tip = new Vector3(side * 1.283, 2.88, -33.842);
    const axis = new Vector3(-0.063 * side, 0.004, 0.193).normalize();
    let moved = 0;
    for (let i = 0; i < updated.count; i++) {
      const p = new Vector3().fromBufferAttribute(updated, i);
      if (Math.sign(p.x) !== side || p.equals(new Vector3().fromBufferAttribute(original, i)))
        continue;
      moved++;
      p.sub(tip);
      expect(p.dot(axis)).toBeGreaterThan(-0.046);
      expect(p.dot(axis)).toBeLessThan(0.0091);
      expect(p.cross(axis).length()).toBeCloseTo(0.024, 3);
    }
    expect(moved).toBeGreaterThan(20);
  }
});

it('beds all six Cirrus wicks in the swept tip with clear trailing ends', async () => {
  const root = await loadTestModel('sr22t');
  const wing = part(root, 'Fuselage_Body', 'Mat_FuselagePaint');
  const carbon = part(root, 'Fuselage_Body', 'Mat_FuselageCarbon');
  const shared = carbon.geometry;
  prepareCirrusWings(root, lifetime());
  expect(carbon.geometry).not.toBe(shared);
  wing.material.side = DoubleSide;
  const p = carbon.geometry.getAttribute('position');
  const ray = new Raycaster();
  const down = new Vector3(0, -1, 0);
  for (const side of [-1, 1])
    for (const span of [5.68, 5.75, 5.81]) {
      const points = Array.from({ length: p.count }, (_, i) =>
        new Vector3().fromBufferAttribute(p, i),
      ).filter((q) => Math.abs(q.x - side * span) < 0.005 && q.z > 0);
      const z = Math.min(...points.map((q) => q.z));
      const y = (Math.min(...points.map((q) => q.y)) + Math.max(...points.map((q) => q.y))) / 2;
      ray.set(new Vector3(side * span, 1, z), down);
      const hits = ray.intersectObject(wing, false);
      expect(hits).toHaveLength(2);
      expect(hits[0]!.point.y).toBeGreaterThan(y);
      expect(hits[1]!.point.y).toBeLessThan(y);
      ray.ray.origin.z = Math.max(...points.map((q) => q.z));
      expect(ray.ray.origin.z - z).toBeCloseTo(0.12, 2);
      expect(ray.intersectObject(wing, false)).toHaveLength(0);
    }
});

it('keeps A350 exit and passenger-view shades open without splitting any pane', async () => {
  const body = await loadTestModel('a350-1000');
  const shape = part(body, 'Doors_windows_and_ports', 'Glass').geometry;
  const p = shape.getAttribute('position');
  const index = shape.getIndex()!;
  const uv = cabinUv(shape);
  const tile = (i: number) => Math.floor(uv.getX(i) * 8);
  const used = new Set<number>();
  let open = 0,
    crossed = 0;
  for (let i = 0; i < index.count; i += 3) {
    const a = tile(index.getX(i)),
      b = tile(index.getX(i + 1)),
      c = tile(index.getX(i + 2));
    if (a !== b || b !== c) crossed++;
    used.add(a);
  }
  for (let i = 0; i < p.count; i++) {
    const door = exitStations.some((d) => Math.abs(p.getZ(i) + 36.895 - d) < 0.16);
    const window = p.getX(i) > 0 && Math.abs(p.getZ(i) - portZ) < 0.15;
    if ((door || window) && tile(i) === 0) open++;
  }
  expect(open).toBe(9 * 20);
  expect(crossed).toBe(0);
  expect(used.size).toBe(8);
  expect(shape.hasAttribute('uv')).toBe(false);
});

it('beds the A350 probe stems and cabin bezels in the hull while keeping their tips clear', async () => {
  const body = await loadTestModel('a350-1000');
  const hull = part(body, 'Fuselage', 'Skin');
  indexStaticRaycasts(hull);
  const ray = new Raycaster();
  const bag = lifetime();
  for (const name of ['Vane', 'Inlay'] as const) {
    const mesh = part(body, 'Doors_windows_and_ports', name);
    const before = mesh.geometry;
    seatPorts(mesh, name, bag);
    expect(mesh.geometry).not.toBe(before);
    const p = mesh.geometry.getAttribute('position');
    const old = before.getAttribute('position');
    let embedded = 0,
      clear = 0;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i),
        station = z + 36.895;
      const probe = name === 'Vane';
      if (
        probe
          ? station > 3 || p.getY(i) > -0.5
          : p.getY(i) < 0.4 ||
            ![6.838, 8.34, 58.04, 59.548].some((s) => Math.abs(s - station) < 0.2)
      )
        continue;
      const x = p.getX(i),
        side = Math.sign(x);
      ray.ray.origin.set(side * 4, p.getY(i), z);
      ray.ray.direction.set(-side, 0, 0);
      const hit = ray.intersectObject(hull, false)[0]!;
      const gap = (x - hit.point.x) * side;
      if (old.getX(i) !== x && gap < 0) embedded++;
      if (old.getX(i) === x && gap > (probe ? 0.12 : 0.012)) clear++;
    }
    expect(embedded, name).toBe(name === 'Vane' ? 160 : 320);
    expect(clear, name).toBe(embedded);
  }
});

it('centres the A350 heat and contrail origins on the two core nozzle lips', async () => {
  const body = await loadTestModel('a350-1000');
  body.updateMatrixWorld(true);
  for (const side of ['L', 'R']) {
    const core = part(body, 'Trent_' + side, 'Titanium');
    const points = core.geometry.getAttribute('position');
    const aft = Math.max(...Array.from({ length: points.count }, (_, i) => points.getZ(i)));
    const centre = new Vector3();
    const vertex = new Vector3();
    let count = 0;
    for (let i = 0; i < points.count; i++) {
      if (aft - points.getZ(i) > 0.001) continue;
      centre.add(vertex.fromBufferAttribute(points, i));
      count++;
    }
    expect(count).toBe(60);
    centre.divideScalar(count).applyMatrix4(core.matrixWorld);
    const [span, y, z] = airbusNozzle;
    expect(centre.distanceTo(new Vector3(side === 'L' ? -span : span, y, z))).toBeLessThan(0.001);
  }
});

it('preserves the authored Trent cowls on both sides and isolates the mounts from the tailplane', async () => {
  const body = await loadTestModel('a350-1000');
  const paint = part(body, 'WingBox', 'Porcelain').material;
  const mounts = ['L', 'R'].map((side) => {
    const group = 'Trent_' + side;
    return {
      group,
      nacelle: part(body, group, 'Nacelle').geometry,
      mount: part(body, group, 'Porcelain').geometry,
    };
  });
  trentSurfaces(body, lifetime());
  expect(paint.name).toBe('Porcelain');
  for (const { group, nacelle, mount } of mounts) {
    expect(part(body, group, 'Nacelle').geometry).toBe(nacelle);
    const fairing = part(body, group, 'TrentMount');
    expect(fairing.material).not.toBe(paint);
    expect(fairing.geometry).not.toBe(mount);
    const uv = nacelle.getAttribute('uv');
    const p = nacelle.getAttribute('position');
    let worst = 0;
    for (let i = 0; i < uv.count; i++) {
      const x = p.getX(i);
      if (Math.abs(x) < 0.001) continue;
      const z = x < 0 ? uv.getX(i) : 1 - uv.getX(i);
      const angle = Math.atan2(p.getY(i), Math.abs(x));
      const v = (x < 0 ? 0.25 : 0.75) - angle / (2 * Math.PI);
      worst = Math.max(
        worst,
        Math.abs(z * 6.31 - p.getZ(i)),
        Math.abs(v - uv.getY(i)) * 2 * Math.PI * 1.94,
      );
    }
    expect(worst).toBeLessThan(0.002);
    for (const geometry of [nacelle, fairing.geometry]) {
      const coordinates = geometry.getAttribute('uv');
      expect(Math.min(...coordinates.array)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...coordinates.array)).toBeLessThanOrEqual(1);
    }
  }
});

it('projects all six An-225 mounts from their rotor axes and isolates their blade material', async () => {
  const body = (await loadTestModel('an-225')).getObjectByName('Airframe')!;
  const shared = part(body, 'D18T', 'Enamel').geometry;
  const duct = part(body, 'D18T', 'Titanium').material;
  const fan = part(body, 'Rotor_L1', 'Titanium');
  d18Surfaces(body, lifetime());
  const mount = part(body, 'D18T', 'D18Mount');
  expect(mount.geometry).not.toBe(shared);
  const uv = mount.geometry.getAttribute('uv');
  const p = mount.geometry.getAttribute('position');
  expect(Math.min(...uv.array)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...uv.array)).toBeLessThanOrEqual(1);
  expect(fan.material).not.toBe(duct);
  for (const rotor of ['L1', 'R1', 'L2', 'R2', 'L3', 'R3']) {
    const group = 'Rotor_' + rotor;
    const hub = body.getObjectByName(group)!.position;
    expect(part(body, group, 'D18Fan').material).toBe(fan.material);
    let forward = Infinity,
      aft = -Infinity;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getX(i) - hub.x) > 1 || p.getY(i) < hub.y) continue;
      forward = Math.min(forward, uv.getX(i) * 10);
      aft = Math.max(aft, uv.getX(i) * 10);
    }
    expect(forward).toBeCloseTo(0.391, 2);
    expect(aft).toBeCloseTo(9.912, 2);
  }
});

it('confines C-17 heat tint to the exhaust without touching the alloy lips or the cached vertices', async () => {
  const body = (await loadTestModel('c-17')).getObjectByName('Airframe')!;
  const alloy = part(body, 'Nacelles', 'Alloy');
  const original = alloy.geometry;
  engineFinishes(body, lifetime());
  expect(alloy.geometry).not.toBe(original);
  const uv = original.getAttribute('uv');
  const before = original.getAttribute('color');
  const after = alloy.geometry.getAttribute('color');
  let hottest = 1,
    changedLips = 0;
  for (let i = 0; i < before.count; i++) {
    const ratio = after.getX(i) / before.getX(i);
    if (uv.getX(i) > 1) hottest = Math.min(hottest, ratio);
    else if (ratio !== 1) changedLips++;
  }
  expect(hottest).toBeLessThan(0.5);
  expect(changedLips).toBe(0);
  for (const group of ['Rotor_L1', 'Rotor_R1', 'Rotor_L2', 'Rotor_R2']) {
    const edge = part(body, group, 'FanEdge').material;
    const blade = part(body, group, 'FanBlade').material;
    expect(edge.color.r).toBeGreaterThan(blade.color.r);
    expect(edge.roughness).toBeLessThan(blade.roughness);
    expect(edge.emissive.getHex() + blade.emissive.getHex()).toBe(0);
  }
});

it(
  'keeps the C-17 standby dials and all six forward displays clear of the glare shield',
  { timeout: 15000 },
  async () => {
    const scene = await loadTestModel('c-17');
    const panels = scene.getObjectByName('FlightInstruments')!;
    const scope = part(scene, panels.name, 'Scope');
    const shared = scope.geometry;
    fitStatusDisplays(panels, lifetime());
    expect(scope.geometry).not.toBe(shared);
    scene.updateMatrixWorld(true);
    const eye = scene.getObjectByName('Pilot_Eye_Anchor')!.getWorldPosition(new Vector3());
    const blockers: Mesh[] = [];
    scene.getObjectByName('FlightDeck')!.traverse((node) => {
      if (
        isMesh(node) &&
        !Array.isArray(node.material) &&
        !['Optic', 'Combiner'].includes(node.material.name)
      )
        blockers.push(node);
    });
    const ray = new Raycaster();
    ray.ray.origin.copy(eye);
    const visible = (point: Vector3) => {
      ray.ray.direction.subVectors(point, eye).normalize();
      ray.far = point.distanceTo(eye) - 0.0006;
      const hit = ray.intersectObjects(blockers, false)[0];
      expect(hit?.object.name, 'Blocked at ' + point.toArray().join(', ')).toBeUndefined();
    };
    for (const side of [-1, 1])
      for (const [x, y, radius] of [
        [0.432, 0.866, 0.052],
        [0.432, 1.021, 0.062],
        [0.966, 0.919, 0.061],
        [0.957, 1.049, 0.041],
      ] as const)
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          visible(
            new Vector3(
              side * x + 0.84 * radius * Math.cos(a),
              y + 0.84 * radius * Math.sin(a),
              2.919 - 26.5,
            ),
          );
        }
    const p = scope.geometry.getAttribute('position');
    let corners = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0.8) continue;
      visible(new Vector3().fromBufferAttribute(p, i));
      corners++;
    }
    expect(corners).toBe(24);
  },
);
