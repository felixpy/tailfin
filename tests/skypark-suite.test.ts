import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { DisposableBag } from '@engine/core/disposable';
import { Group, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import type { Model } from '@/plugins/sdk';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { createSuite, suiteViews } from '@/plugins/builtin/skypark/suite';
import { suites, floorMaterial, furniture } from '@/plugins/builtin/skypark/suite-plan';
import { CabinHull } from '@/plugins/sdk/deck/cabin-hull';
import { suiteWalk } from '@/plugins/builtin/skypark/suite-walk';
import { grid, restoreField } from '@/plugins/builtin/skypark/suite-grid';

const layouts = { 'sky-gate': gate, corona, nadir };
const parks = ['sky-gate', 'corona', 'nadir'] as const;

describe.each(parks)('%s private quarters', (id) => {
  it('keeps all four arrival points out of the furniture and the glass', () => {
    const walker = suiteWalk(id);
    for (const { x, z } of suiteViews(id)) {
      walker.place(x, z);
      expect(walker.advance(0.1, new Vector2(), 0)).toBe(0);
      for (const b of furniture(id)) {
        const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2 + b.r);
        const dz = Math.max(0, Math.abs(z - b.z) - b.d / 2 + b.r);
        expect(Math.hypot(dx, dz) - b.r).toBeGreaterThan(0.23);
      }
    }
    walker.place(0, 2.29);
    const input = new Vector2(0, 3.27);
    for (let i = 0; i < 24; i++) walker.advance(0.15, input, 0);
    expect(walker.foot.y).toBeCloseTo(id === 'sky-gate' ? -2.514 : -2.564);
    expect(walker.advance(0.15, input, 0)).toBeCloseTo(0, 7);
    expect(walker.velocity.length()).toBeCloseTo(0, 7);
    expect(floorMaterial(id, 0, 0.51)).toBe('carpet');
    expect(floorMaterial(id, 0, -2.4)).toBe(id === 'nadir' ? 'glass' : 'stone');
    walker.place(0, 0.25);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 16; i++) walker.advance(0.15, input.set(side * 3.27, 0), 0);
      expect(walker.foot.x * side).toBeGreaterThan(1.2);
      expect(walker.foot.x * side).toBeLessThan(1.43);
    }
  });
  it('enters at eye level, stays attached through a world rebase and releases the room on exit', () => {
    const bag = new DisposableBag();
    onTestFinished(() => bag.dispose());
    const ship = new CabinHull();
    expect(ship.enabled).toBe(false);
    ship.position.set(1042, 12000, -9324);
    ship.rotation.set(0.031, 1.684, -0.018, 'YXZ');
    const action = createSuite(
      {
        id,
        layout: layouts[id],
        bag,
        model: {
          scene: new Group(),
          byName: new Map(),
          getNode: () => undefined,
          gltf: {} as Model['gltf'],
          animations: [],
        },
        lighting: { sunElevation: 22, sunAzimuth: 159 },
        sampleElevation: () => 610,
        reduceFlashes: () => false,
      },
      ship,
    );
    const camera = new PerspectiveCamera(64, 1440 / 700);
    const carrier = new Vector3(28, 0, -92);
    const step = (dt: number) => action.step(dt, carrier, { x: 0, z: 1 }, camera);
    expect(action.trigger(true)).toBe(true);
    expect(step(0)).toBe(true);
    expect(action.status()).toMatchObject({ following: true, phase: 'quarters', activeView: 1 });
    expect(action.world.children).toHaveLength(1);
    const room = action.world;
    room.updateMatrixWorld(true);
    const cutAway = (x: number, y: number, z: number) => {
      const point = room.localToWorld(new Vector3(x, y, z));
      return ship.enabled && ship.clippingPlanes.every((plane) => plane.distanceToPoint(point) < 0);
    };
    expect(ship.clipIntersection).toBe(true);
    expect(cutAway(0, 1.55, 4.2)).toBe(true);
    expect(cutAway(0, 1.55, -4.2)).toBe(false);
    expect(cutAway(0, -1, 4.2)).toBe(false);
    expect(action.status().perspective).toBe('third');
    expect(action.pilot?.photoSubject?.()).toBeDefined();
    expect(camera.position.distanceTo(action.pilot!.position)).toBeGreaterThan(1.3);
    expect(action.pilot?.button?.('perspective', true)).toBe(true);
    action.pilot?.button?.('perspective', false);
    expect(step(0)).toBe(true);
    expect(action.status().perspective).toBe('first');
    const head = room.worldToLocal(camera.position.clone());
    expect(head.y).toBeCloseTo(1.572, 5);
    expect(
      ship
        .worldToLocal(room.getWorldPosition(new Vector3()))
        .distanceTo(new Vector3(...suites[id].origin)),
    ).toBeLessThan(0.001);
    expect(action.pilot!.velocity).toEqual(carrier);
    const before = camera.position.clone(),
      shift = new Vector3(-13600, 0, 50510);
    ship.position.add(shift);
    action.rebase((x, z) => ({ x: x + shift.x, z: z + shift.z }));
    expect(step(0)).toBe(false);
    expect(camera.position.distanceTo(before.add(shift))).toBeLessThan(0.001);
    expect(cutAway(0, 1.55, 4.2)).toBe(true);
    action.pilot!.control({
      rollAxis: 0,
      pitchAxis: 1,
      rudderAxis: 0,
      throttleAxis: 0,
      level: false,
    });
    for (let i = 0; i < 50; i++) step(0.1);
    expect(action.status().atWindow).toBe(true);
    const drift = action
      .pilot!.velocity.clone()
      .sub(carrier)
      .applyQuaternion(room.quaternion.clone().invert());
    expect(drift.z).toBeCloseTo(0, 6);
    expect(drift.x).toBeCloseTo(1.6 * Math.sin(0.016), 5);
    action.pilot!.control({
      rollAxis: 0,
      pitchAxis: 0,
      rudderAxis: 0,
      throttleAxis: 0,
      level: false,
    });
    for (let i = 0; i < 5; i++) step(0.1);
    expect(action.pilot!.velocity.distanceTo(carrier)).toBeLessThan(0.0001);
    expect(action.selectView?.(5)).toBe(false);
    for (const v of [3, 4, 2, 1]) {
      expect(action.selectView?.(v)).toBe(true);
      expect(step(0)).toBe(true);
      expect(action.status().activeView).toBe(v);
      expect(camera.matrixWorld.elements.every(Number.isFinite)).toBe(true);
    }
    expect(action.trigger(true)).toBe(false);
    expect(room.visible).toBe(true);
    action.releaseView();
    expect(ship.enabled).toBe(false);
    expect(room.visible).toBe(false);
    expect(room.children).toHaveLength(0);
    expect(action.pilot).toBeUndefined();
    expect(action.status().phase).toBe('cruise');
  });
  it('decodes the shipped room field and rejects stale or truncated lighting data', async () => {
    const raw = gunzipSync(await readFile('src/plugins/builtin/skypark/' + id + '-quarters.bin'));
    const out = new Uint8Array(grid.nx * grid.ny * grid.nz * 4);
    expect(restoreField(out, raw.subarray(0, -1))).toBe(false);
    const radiance = new Uint8Array(grid.panorama * grid.panorama * 2);
    expect(restoreField(out, raw, radiance.subarray(4))).toBe(false);
    expect(restoreField(out, raw, radiance)).toBe(true);
    const channels = Array.from({ length: 4 }, () => new Set<number>());
    for (let i = 0; i < out.length; i += 4 * 97) {
      for (let ch = 0; ch < 4; ch++) channels[ch]!.add(out[i + ch]!);
    }
    for (const levels of channels) expect(levels.size).toBeGreaterThan(3);
    let emitters = 0;
    for (let i = 3; i < radiance.length; i += 4) if (radiance[i]) emitters++;
    expect(emitters).toBeGreaterThan(0);
    expect(emitters).toBeLessThan(radiance.length / 4);
    expect(out.includes(0)).toBe(true);
    expect(out.includes(255)).toBe(true);
    raw[4] = grid.version + 1;
    expect(restoreField(out, raw)).toBe(false);
  });
});
