import { DisposableBag } from '@engine/core/disposable';
import {
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createCaps } from '@/aircraft/models/sr22t/caps';
import { isMesh } from '@/aircraft/mesh';
import { deployment, forward, opening } from '@/aircraft/models/sr22t/caps-motion';
import { loadTestModel } from './glb';

const breeze = { x: 2, z: 1 };
const speed = new Vector3(0, 0, -61);
function setup(altitude = 2500) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const aircraft = new Group(),
    carrier = new Group();
  carrier.add(aircraft);
  carrier.position.set(120, altitude, 30);
  carrier.rotation.set(0.05, 1.3, -0.08, 'YXZ');
  const demo = createCaps(carrier, aircraft, bag, () => 300);
  const camera = new PerspectiveCamera(60, 16 / 9);
  const step = (dt: number) => demo.step(dt, speed, breeze, camera);
  return { demo, carrier, aircraft, camera, step };
}

describe('SR22T CAPS demonstration', () => {
  it('extracts before inflation, then lengthens just the aft harness to level the airframe', () => {
    const m = deployment();
    m.sample(1.47, 0, 0);
    expect(m.state.extraction).toBeGreaterThan(0);
    expect(m.state.depth).toBe(0);
    const attitudes: number[] = [],
      lengths: number[] = [];
    for (const t of [4.12, 9.75, 17.5]) {
      m.sample(t, 0, 0);
      const { attitude, junction } = m.state;
      attitudes.push(new Euler().setFromQuaternion(attitude, 'YXZ').x);
      const at = junction.clone().applyQuaternion(attitude.clone().invert());
      lengths.push(at.distanceTo(opening));
      expect(at.distanceTo(forward)).toBeCloseTo(5.53, 3);
    }
    expect(attitudes[0]).toBeGreaterThan(0.2);
    expect(attitudes[1]).toBeLessThan(-0.45);
    expect(Math.abs(attitudes[2]!)).toBeLessThan(0.075);
    expect(lengths[0]).toBeCloseTo(lengths[1]!);
    expect(lengths[2]).toBeGreaterThan(lengths[0]! + 1);
  });
  it('can be cancelled at any stage, preserving the actual painted airframe, camera controls and carrier transform', () => {
    const { demo, carrier, aircraft, camera, step } = setup();
    const location = carrier.position.clone(),
      attitude = carrier.quaternion.clone();
    expect(demo.status().prompt?.label['zh-CN']).toBeTruthy();
    for (const t of [0.3, 1, 3.6, 8, 14.5]) {
      expect(demo.trigger(false)).toBe(true);
      expect(demo.holdCarrier).toBe(true);
      expect(step(t)).toBe(true);
      expect(demo.status().prompt?.label.en).toBe('Resume flight');
      expect(aircraft.parent?.parent).toBe(demo.world);
      const pos = camera.position.clone(),
        at = demo.world.position.clone();
      demo.orbit(55, -26);
      demo.zoom(-90);
      expect(step(0)).toBe(false);
      expect(camera.position.distanceTo(pos)).toBeGreaterThan(0.25);
      expect(demo.world.position.equals(at)).toBe(true);
      expect(demo.trigger(true)).toBe(true);
      expect(demo.pilot).toBeUndefined();
      expect(demo.holdCarrier).toBe(false);
      expect(aircraft.parent).toBe(carrier);
      expect(carrier.position.equals(location)).toBe(true);
      expect(carrier.quaternion.equals(attitude)).toBe(true);
      expect(step(0.1)).toBe(true);
    }
  });
  it('arrests descent above terrain and keeps the origin shift separate from the aircraft', () => {
    const { demo, carrier, step } = setup(307);
    demo.trigger(true);
    step(19);
    expect(demo.status().phase).toBe('descent');
    const held = demo.world.position.clone();
    expect(held.y).toBeGreaterThan(345);
    expect(demo.pilot!.velocity.x).toBeCloseTo(breeze.x);
    demo.rebase((x, z) => ({ x: x - 925, z: z + 320 }));
    step(0);
    expect(demo.world.position.x).toBeCloseTo(held.x - 925);
    expect(demo.world.position.z).toBeCloseTo(held.z + 320);
    expect(carrier.position.y).toBe(307);
    demo.reset();
    expect(demo.following).toBe(false);
  });
  it('keeps the load-bearing lines outside the real fuselage, canopy glass and empennage', async () => {
    const plane = await loadTestModel('sr22t');
    plane.traverse((mesh) => {
      if (isMesh(mesh) && !Array.isArray(mesh.material)) mesh.material.side = DoubleSide;
    });
    const bag = new DisposableBag();
    onTestFinished(() => bag.dispose());
    const holder = new Group();
    holder.add(plane);
    holder.position.y = 500;
    const demo = createCaps(holder, plane, bag, () => 0);
    const camera = new PerspectiveCamera();
    const disk = plane.getObjectByName('Prop_BlurDisk')!;
    const hub = plane.getObjectByName('Prop_Hub')!;
    if (!isMesh(disk) || Array.isArray(disk.material)) throw new Error('Missing propeller');
    const opacity = disk.material.opacity;
    hub.rotation.z = 0.74;
    demo.trigger(true);
    const bridles = demo.world.getObjectByName('CAPS bridles') as InstancedMesh;
    const ray = new Raycaster();
    let firstHit = '';
    const matrix = new Matrix4();
    let previous = 0;
    for (const t of [
      1.25, 1.35, 1.5, 1.65, 1.85, 1.99, 2.16, 3.5, 5.1, 7.2, 9.9, 11.3, 12.1, 15.3,
    ]) {
      demo.step(t - previous, speed, breeze, camera);
      previous = t;
      demo.world.updateMatrixWorld();
      for (let i = 0; i < bridles.count; i++) {
        bridles.getMatrixAt(i, matrix);
        matrix.premultiply(bridles.matrixWorld);
        const a = new Vector3(0, -0.5, 0).applyMatrix4(matrix);
        const b = new Vector3(0, 0.5, 0).applyMatrix4(matrix);
        ray.set(a, b.clone().sub(a).normalize());
        ray.near = 0.06;
        ray.far = a.distanceTo(b);
        const hit = ray.intersectObject(plane, true)[0];
        if (hit && !firstHit) firstHit = [hit.object.name, t, ...hit.point.toArray()].join(' ');
      }
    }
    expect(firstHit).toBe('');
    expect(disk.material.opacity).toBe(0);
    demo.releaseView();
    expect(disk.material.opacity).toBe(opacity);
    expect(hub.rotation.z).toBeCloseTo(0.74);
    expect(plane.parent).toBe(holder);
  });
  it.each([1440 / 700, 390 / 844])('retains the canopy and wing tips at aspect %f', (aspect) => {
    const { demo, camera, aircraft, step } = setup();
    camera.aspect = aspect;
    demo.trigger(true);
    const cloth = demo.world.getObjectByName('CAPS canopy') as Mesh;
    const lines = demo.world.getObjectByName('CAPS suspension') as InstancedMesh;
    const position = cloth.geometry.getAttribute('position');
    const local = new Vector3(),
      matrix = new Matrix4();
    let high = 0,
      wide = 0;
    function bounds() {
      local.project(camera);
      high = Math.max(high, Math.abs(local.y));
      wide = Math.max(wide, Math.abs(local.x));
    }
    for (let i = 0; i < 84; i++) {
      step(0.18);
      demo.world.updateMatrixWorld();
      camera.updateMatrixWorld();
      for (const x of [-5.84, 5.84]) {
        local.set(x, 0.15, 0).applyMatrix4(aircraft.matrixWorld);
        bounds();
      }
      if (!cloth.visible) continue;
      for (let v = 0; v < position.count; v += 11) {
        local.fromBufferAttribute(position, v).applyMatrix4(cloth.matrixWorld);
        bounds();
      }
      lines.getMatrixAt(1, matrix);
      const tip = local.set(0, 0.5, 0).applyMatrix4(matrix).applyMatrix4(lines.matrixWorld);
      const rim = new Vector3().fromBufferAttribute(position, 0).applyMatrix4(cloth.matrixWorld);
      expect(tip.distanceTo(rim)).toBeLessThan(1e-4);
    }
    expect(high).toBeLessThan(0.9);
    expect(wide).toBeLessThan(0.94);
  });
});
