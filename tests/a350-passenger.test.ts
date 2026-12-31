import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  type Mesh,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
} from 'three/webgpu';
import { isMesh } from '@/aircraft/mesh';
import { expect, it, onTestFinished } from 'vitest';
import { passengerSequence } from '@/aircraft/models/a350/passenger';
import { duration, portZ } from '@/aircraft/models/a350/passenger-camera';
import { wingFlex } from '@/aircraft/models/a350/wing-flex';
import { contrails, icePotential } from '@/aircraft/models/a350/contrails';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { HEAVY_CRUISE } from '@/config/flight-profiles';
import { createInitialTelemetry } from '@/simulation/flight-atmosphere';
import { LOCALES } from '@/i18n/language';
import { loadTestModel } from './glb';

function life() {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return bag;
}
function weather() {
  return createInitialTelemetry('swiss-alps', 0.84, HEAVY_CRUISE.cruiseKt, HEAVY_CRUISE.envelope);
}

async function sequence() {
  const root = await loadTestModel('a350-1000');
  const body = root.getObjectByName('Airframe')!;
  const settings = { ...DEFAULT_FLIGHT_SETTINGS, aircraft: 'a350-1000' as const, autopilot: false };
  const { action, preparePreview } = passengerSequence(root, body, life(), settings, () => -1200);
  const camera = new PerspectiveCamera(65, 16 / 9);
  const carrier = new Vector3(0, 0, -237);
  function step(dt: number) {
    const cut = action.step(dt, carrier, { x: 4, z: 7 }, camera);
    camera.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    return cut;
  }
  return { root, body, step, action, camera, preparePreview };
}

it('starts from the matching GLB cabin window and restores the shell on either exit path', async () => {
  const { root, body, step, camera, action, preparePreview } = await sequence();
  const skin = body.getObjectByName('Fuselage')!;
  const ports = body.getObjectByName('Doors_windows_and_ports')!;
  const liner = root.getObjectByName('A350 · starboard window')!;
  const glass = ports.children.find(
    (p) => isMesh(p) && !Array.isArray(p.material) && p.material.name === 'Glass',
  ) as Mesh;
  const pane = glass.geometry.getAttribute('position');
  const bounds = new Box3();
  const v = new Vector3();
  for (let i = 0; i < pane.count; i++) {
    v.fromBufferAttribute(pane, i);
    if (v.x > 0 && Math.abs(v.z - portZ) < 0.18) bounds.expandByPoint(v);
  }
  expect(bounds.getCenter(v).distanceTo(new Vector3(2.91, 0.69, portZ))).toBeLessThan(0.023);
  expect(action.id).toBe('primary');
  expect(action.manualView).toBe(true);
  expect(action.pilot).toBeUndefined();
  for (const locale of LOCALES) expect(action.status().prompt?.label[locale]).toBeTruthy();
  expect(action.trigger(false)).toBe(true);
  expect(step(0)).toBe(true);
  expect(step(0)).toBe(false);
  expect(liner.visible).toBe(true);
  expect(skin.visible || ports.visible).toBe(false);
  const preview = body.clone();
  preparePreview(preview);
  expect(preview.getObjectByName('Fuselage')!.visible).toBe(true);
  expect(skin.visible).toBe(false);
  const ray = new Raycaster();
  for (const t of [0, 1, 1, 1, 0.8, 0.5, 0.4]) {
    step(t);
    ray.setFromCamera(new Vector2(), camera);
    expect(ray.intersectObject(liner)).toHaveLength(0);
  }
  const paused = camera.position.clone();
  step(0);
  expect(camera.position).toEqual(paused);
  action.trigger(true);
  expect(action.following).toBe(false);
  expect(skin.visible && ports.visible).toBe(true);
  expect(liner.visible).toBe(false);
  expect(step(0)).toBe(true);
  action.trigger(true);
  step(duration);
  expect(action.status()).toMatchObject({ following: false, phase: 'cruise', elapsedSeconds: 0 });
  expect(skin.visible && ports.visible).toBe(true);
});

it('flies the exterior arc without camera jumps or changing the flight path', async () => {
  const { root, body, step, action, camera } = await sequence();
  root.position.set(-26900, 10668, 41061);
  root.rotation.set(0.02, 0.83, 0.093, 'YXZ');
  const point = root.position.clone(),
    attitude = root.quaternion.clone();
  action.trigger(true);
  step(0);
  const previous = camera.position.clone();
  const q = camera.quaternion.clone();
  const ray = new Raycaster();
  const phases = new Set();
  let closest = Infinity;
  let translation = 0,
    rotation = 0;
  for (let i = 1; i < duration * 60; i++) {
    step(1 / 60);
    phases.add(action.status().phase);
    translation = Math.max(translation, camera.position.distanceTo(previous));
    rotation = Math.max(rotation, camera.quaternion.angleTo(q));
    previous.copy(camera.position);
    q.copy(camera.quaternion);
    if (i % 24 === 0 && i > 300) {
      ray.setFromCamera(new Vector2(), camera);
      const first = ray.intersectObject(body)[0];
      if (first) closest = Math.min(closest, first.distance);
    }
  }
  expect(phases).toEqual(new Set(['window', 'wing', 'formation']));
  expect(translation).toBeLessThan(0.34);
  expect(rotation).toBeLessThan(0.023);
  expect(closest).toBeGreaterThan(1.5);
  expect(closest).toBeLessThan(32);
  expect(root.position).toEqual(point);
  expect(root.quaternion.equals(attitude)).toBe(true);
  expect(step(1 / 60)).toBe(true);
  expect(action.following).toBe(false);
});

it('flexes the tips and control surfaces together and keeps the engine attachment fixed', async () => {
  const root = await loadTestModel('a350-1000');
  const body = root.getObjectByName('Airframe')!;
  const wing = body
    .getObjectByName('WingBox')!
    .children.find(
      (m) => isMesh(m) && !Array.isArray(m.material) && m.material.name === 'Wing',
    ) as Mesh;
  const original = wing.geometry;
  const update = wingFlex(body, life());
  expect(wing.geometry).not.toBe(original);
  const position = wing.geometry.getAttribute('position');
  const flex = wing.geometry.morphAttributes.position![1]!;
  let inboard = 0,
    outboard = 0;
  for (let i = 0; i < position.count; i++) {
    if (position.getX(i) <= 11.75) inboard = Math.max(inboard, Math.abs(flex.getY(i)));
    else outboard = Math.max(outboard, flex.getY(i));
  }
  expect(inboard).toBe(0);
  expect(outboard).toBeGreaterThan(0.73);
  const f = weather();
  update(f, 0, 0);
  const before = [...wing.morphTargetInfluences!];
  f.gLoad = 1.6;
  update(f, 0, 5);
  expect(wing.morphTargetInfluences).toEqual(before);
  for (let i = 1; i <= 120; i++) update(f, 1 / 60, i / 60);
  expect(wing.morphTargetInfluences![1]).toBeGreaterThan(0.55);
  const panel = body.getObjectByName('JetRollR4')!.children[0] as Mesh;
  expect(panel.morphTargetInfluences).toEqual(wing.morphTargetInfluences);
});

it('requires cold moist cruise air and transports both plumes through floating-origin shifts', () => {
  const f = weather();
  expect(icePotential(f, 0.52)).toBeGreaterThan(0.77);
  expect(icePotential({ ...f, weather: 'sky-clear' }, 0.52)).toBe(0);
  expect(icePotential({ ...f, onGround: true }, 0.81)).toBe(0);
  expect(icePotential({ ...f, posY: 2100 }, 0.81)).toBe(0);
  expect(icePotential({ ...f, oatC: -35 }, 0.81)).toBe(0);
  expect(icePotential({ ...f, throttle: 0 }, 0.81)).toBe(0);
  const world = new Group(),
    root = new Group(),
    camera = new PerspectiveCamera();
  const ice = contrails(root, world, life());
  const wind = { x: 18, z: 4 };
  ice.update({ ...f, oatC: 0 }, 0.1, camera, wind, 18, 0.51);
  expect(world.children).toHaveLength(0);
  for (let i = 0; i < 26; i++) {
    root.position.z -= 4;
    ice.update(f, 1 / 60, camera, wind, 18, 0.51);
  }
  const trail = world.children[0] as Mesh;
  expect(trail.visible).toBe(true);
  const geometry = trail.geometry;
  const pos = geometry.getAttribute('position');
  function center(first: number) {
    const p = new Vector3(),
      q = new Vector3();
    for (let i = 0; i < 4; i++) p.add(q.fromBufferAttribute(pos, first + i));
    return p.multiplyScalar(0.25);
  }
  const left = center(0),
    right = center(4);
  expect(right.x - left.x).toBeGreaterThan(18);
  expect((left.x + right.x) / 2).toBeGreaterThan(6);
  expect(left.z - root.position.z).toBeGreaterThan(100);
  const shift = new Vector3(15000, 0, -27700);
  root.position.add(shift);
  ice.rebase((x, z) => ({ x: x + shift.x, z: z + shift.z }));
  ice.update(f, 0, camera, wind, 18, 0.51);
  expect(center(0).distanceTo(left.add(shift))).toBeLessThan(0.003);
  for (let i = 0; i < 40; i++) ice.update({ ...f, oatC: 1 }, 0.1, camera, wind, 18, 0.51);
  expect(trail.visible).toBe(false);
  ice.reset();
  expect(trail.visible).toBe(false);
});

it('keeps both nozzles readable while trucking through the wake and preserves the wing view', () => {
  const root = new Group(),
    world = new Group(),
    camera = new PerspectiveCamera();
  const ice = contrails(root, world, life());
  const f = weather();
  const update = (dt = 0) => ice.update(f, dt, camera, { x: 23.6, z: -6 }, 18, 0.77);
  for (let frame = 60; frame >= 0; frame--) {
    root.position.z = frame * 4.2;
    update(1 / 60);
  }
  const { geometry } = world.children[0] as Mesh;
  const pos = geometry.getAttribute('position'),
    color = geometry.getAttribute('color');
  const center = new Vector3(),
    corner = new Vector3();
  function puff(i: number) {
    corner.fromBufferAttribute(pos, i);
    center.fromBufferAttribute(pos, i + 2).lerp(corner, 0.5);
    return color.getW(i);
  }

  const nozzles = [-10.5, 10.5].map((x) => new Vector3(x, -3.37, -4.385));
  const target = new Vector3();
  let worst = 0;
  for (let x = -20; x <= 20; x++) {
    camera.position.set(x, -3.6, 114);
    update();
    for (const nozzle of nozzles) {
      let transmission = 1;
      for (let i = 0; i < pos.count; i += 4) {
        const alpha = puff(i);
        const t = (center.z - nozzle.z) / (camera.position.z - nozzle.z);
        if (!alpha || t < 0 || t >= 1) continue;
        target.lerpVectors(nozzle, camera.position, t);
        if (center.distanceToSquared(target) <= center.distanceToSquared(corner) / 2)
          transmission *= 1 - alpha;
      }
      worst = Math.max(worst, 1 - transmission);
    }
  }
  expect(worst).toBeLessThan(0.2);

  camera.position.set(31.5, 7, -2.5);
  camera.lookAt(20, 0, 70);
  update();
  let port = Infinity,
    starboard = Infinity;
  for (let i = 0; i < pos.count; i += 4) {
    if (puff(i) < 0.12) continue;
    if (center.x < 0) port = Math.min(port, center.z);
    else starboard = Math.min(starboard, center.z);
  }
  for (const z of [port, starboard]) {
    expect(z).toBeGreaterThan(28);
    expect(z).toBeLessThan(70);
  }
});

it('fades each plume continuously as the chase camera crosses the wake in a crosswind', () => {
  const root = new Group(),
    world = new Group(),
    camera = new PerspectiveCamera();
  const ice = contrails(root, world, life());
  const f = weather();
  const previous = [0, 0];
  let minimum = 1,
    jump = 0;
  for (let frame = -60; frame <= 88; frame++) {
    root.position.z = -4.2 * frame;
    camera.position.set(22 - 0.5 * Math.max(0, frame), -3.6, root.position.z + 114);
    ice.update(f, 1 / 60, camera, { x: 23.6, z: -6 }, 18, 0.77);
    if (frame < 0) continue;
    const color = (world.children[0] as Mesh).geometry.getAttribute('color');
    for (let side = 0; side < 2; side++) {
      let transmission = 1;
      for (let i = side * 4; i < color.count; i += 8) transmission *= 1 - color.getW(i);
      minimum = Math.min(minimum, 1 - transmission);
      if (frame) jump = Math.max(jump, Math.abs(previous[side]! - transmission));
      previous[side] = transmission;
    }
  }
  expect(minimum).toBeGreaterThan(0.05);
  expect(jump).toBeLessThan(0.13);
});
