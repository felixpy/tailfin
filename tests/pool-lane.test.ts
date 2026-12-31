import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  InstancedMesh,
  Line3,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import type { VehicleContext, Model } from '@/plugins/sdk';
import { createTrainingLane } from '@/plugins/sdk/pool/lane';
import { group, laneAxis, rimRadius, spanLength, start, x } from '@/plugins/sdk/pool/lane-axis';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { poseSwimmer } from '@/plugins/sdk/pool/swim-avatar';
import { waterLevel } from '@/plugins/sdk/pool/surface';
import { swimmer } from './pool-swimmer';

function mesh(part: Object3D): part is Mesh {
  return part instanceof Mesh;
}
function batch(part: Object3D): part is InstancedMesh {
  return part instanceof InstancedMesh;
}

describe('Training lane', () => {
  let bag: DisposableBag;
  let lane: ReturnType<typeof createTrainingLane>;
  let spans: ReturnType<typeof laneAxis>;
  let discs: InstancedMesh;
  const axis = new Matrix4();
  function point(index: number, dz = 0) {
    discs.getMatrixAt(index, axis);
    return new Vector3(0, 0, dz).applyMatrix4(axis);
  }
  function fit() {
    const first = point(0, -0.02),
      last = point(359, 0.02);
    expect(first.distanceTo(new Vector3(1.9, waterLevel, -8.7))).toBeLessThan(1e-6);
    expect(last.distanceTo(new Vector3(1.9, waterLevel, 5.7))).toBeLessThan(1e-6);
    let gap = 0;
    for (let i = 1; i < discs.count; i++)
      gap = Math.max(gap, point(i - 1, 0.02).distanceTo(point(i, -0.02)));
    return gap;
  }
  beforeEach(() => {
    bag = new DisposableBag();
    const ctx: VehicleContext = {
      bag,
      id: 'nadir',
      lighting: { sunElevation: 36, sunAzimuth: 245 },
      sampleElevation: () => 0,
      reduceFlashes: () => false,
      model: {
        animations: [],
        scene: new Group(),
        byName: new Map(),
        getNode: () => undefined,
        gltf: {} as Model['gltf'],
      },
    };
    lane = createTrainingLane(ctx);
    spans = laneAxis(ctx);
    const bank = lane.root.children.find(batch);
    if (!bank) throw new Error('Missing roller bank');
    discs = bank;
  });
  afterEach(() => bag.dispose());
  it('samples roller shading and packed paint inside the covered edge', () => {
    const anchor = lane.root.children.find((part) => mesh(part) && !batch(part));
    if (!(anchor instanceof Mesh)) throw new Error('Missing lane anchors');
    for (const part of [anchor, discs]) {
      if (!(part.material instanceof MeshStandardNodeMaterial))
        throw new Error('Missing lane paint');
      for (const input of [part.material.colorNode, part.material.roughnessNode]) {
        const modes: unknown[] = [];
        input?.traverse((node) => {
          if ('interpolationSampling' in node) modes.push(node.interpolationSampling);
        });
        expect(modes, part.name).toContain('centroid');
      }
    }
  });
  it('places the spring and take-up reel into the opposite end walls at the waterline', () => {
    const fitting = lane.root.children.find((part) => mesh(part) && !batch(part))!;
    const box = new Box3().setFromObject(fitting);
    expect(box.min.z).toBeCloseTo(-9.058, 4);
    expect(box.max.z).toBeCloseTo(6.058, 4);
    expect(box.min.y).toBeLessThan(waterLevel);
    expect(box.max.y).toBeGreaterThan(waterLevel);
    expect(box.max.y).toBeLessThan(0);
    expect(discs.count).toBe(360);
    expect(fit()).toBeLessThan(1e-6);
  });
  it('keeps a 100 mm rim and 4 mm cable with sparse turn markers', () => {
    const positions = discs.geometry.getAttribute('position');
    const colours = discs.geometry.getAttribute('resin');
    let rim = 0,
      wire = 0;
    for (let i = 0; i < positions.count; i++) {
      const r = Math.hypot(positions.getX(i), positions.getY(i));
      rim = Math.max(rim, r);
      if (Math.abs(positions.getZ(i)) > 0.0199) wire = Math.max(wire, r);
    }
    expect(2 * rim).toBeCloseTo(0.1, 5);
    expect(2 * wire).toBeCloseTo(0.004, 5);
    expect(colours.count).toBe(discs.count);
    for (let i = 0; i < discs.count; i++) {
      const coral = colours.getX(i) > colours.getZ(i) * 3;
      expect(coral).toBe(i < 9 || i >= 351);
    }
  });
  it('responds locally to a swimmer, settles and keeps the terminal connections fixed', () => {
    const eye = new Vector3(2.03, 0.146, -1.5);
    const rest = point(180);
    for (let i = 0; i < 30; i++) lane.animate(1 / 60, eye);
    expect(point(180).x).toBeLessThan(rest.x - 0.025);
    expect(Math.abs(point(70).x - 1.9)).toBeLessThan(0.002);
    expect(fit()).toBeLessThan(1e-6);
    eye.set(2.4, 1.55, 7);
    for (let i = 0; i < 120; i++) lane.animate(1 / 60, eye);
    expect(point(180).x).toBeCloseTo(1.9, 3);
    let height = 0;
    for (let i = 0; i < discs.count; i++)
      height = Math.max(height, Math.abs(point(i).y - waterLevel));
    expect(height).toBeLessThan(0.01);
    expect(height).toBeGreaterThan(0.002);
    expect(fit()).toBeLessThan(1e-6);
  });
  it.each([15, 120])('stays partly submerged when crossing the cable at %i fps', (hz) => {
    const eye = new Vector3(2.9, 0.146, -1.5);
    let contact = 0;
    let furthest = 0;
    let rebound = 0;
    for (let i = 0; i <= hz * 2; i++) {
      eye.x = 2.9 - i / hz;
      lane.animate(1 / hz, eye);
      const centre = point(180);
      if (i === hz) contact = centre.x - 1.9;
      furthest = Math.max(furthest, Math.abs(centre.y - waterLevel));
      rebound = Math.max(rebound, centre.x - 1.9);
    }
    expect(contact).toBeCloseTo(-0.074, 2);
    expect(furthest).toBeLessThan(0.034);
    expect(rebound).toBeGreaterThan(0.027);
    expect(fit()).toBeLessThan(1e-6);
  });
  it.each([15, 120])(
    'clears the rising skin and keeps optical spans on the loaded cable at %i fps',
    async (hz) => {
      const { model, root, skin } = await swimmer();
      const pose = poseSwimmer(model, root);
      const eye = new Vector3(x, waterLevel - 0.74, -1.5);
      const motion = poolMotion(eye, waterLevel, false, undefined, undefined, true);
      motion.reset();
      const dt = 1 / hz;
      const lines = spans.map(() => new Line3());
      const vertex = new Vector3(),
        nearest = new Vector3();
      const indices = skin.geometry.getAttribute('skinIndex');
      const upper = [];
      for (let i = 0; i < indices.count; i += 19) {
        const part = skin.skeleton.bones[indices.getX(i)]!.name;
        if (/^(Helmet|Nape|Clavicle|Arm|Chest|Spine)/.test(part)) upper.push(i);
      }
      let closest = Infinity,
        bend = 0;
      for (let i = 0; i < 1.8 * hz; i++) {
        motion.step(dt, { pitchAxis: 0, rollAxis: 0, throttleAxis: 1, sprint: true }, 0);
        pose(motion, eye, 0, dt, i * dt);
        root.updateMatrixWorld(true);
        lane.animate(dt, eye, motion.laneSide, root);
        for (const [k, segment] of lines.entries()) {
          const span = spans[k]!;
          segment.start.set(x + span.x, waterLevel + span.y, start + k * spanLength);
          segment.end.set(x + span.z, waterLevel + span.w, start + (k + 1) * spanLength);
          bend = Math.max(bend, span.x);
        }
        for (const j of upper) {
          skin.getVertexPosition(j, vertex).applyMatrix4(skin.matrixWorld);
          if (Math.abs(vertex.y - waterLevel) > 0.15) continue;
          const k = Math.floor((vertex.z - start) / spanLength);
          for (let n = k - 1; n <= k + 1; n++) {
            lines[n]!.closestPointToPoint(vertex, true, nearest);
            closest = Math.min(closest, nearest.distanceTo(vertex) - rimRadius);
          }
        }
      }
      expect(closest).toBeGreaterThan(0);
      expect(closest).toBeLessThan(0.07);
      expect(bend).toBeGreaterThan(0.15);
      expect(eye.x).toBeLessThan(x);
      expect(fit()).toBeLessThan(1e-6);
      for (const [i, segment] of lines.entries()) {
        expect(point(i * group, -0.02).distanceTo(segment.start)).toBeLessThan(1e-6);
        expect(point((i + 1) * group - 1, 0.02).distanceTo(segment.end)).toBeLessThan(1e-6);
      }
      for (let i = 0; i < 3 * hz; i++) {
        motion.step(dt, { pitchAxis: 0, rollAxis: 0, throttleAxis: -1, sprint: true }, 0);
        pose(motion, eye, 0, dt, 1.8 + i * dt);
        root.updateMatrixWorld(true);
        lane.animate(dt, eye, motion.laneSide, root);
      }
      expect(motion.depth).toBeGreaterThan(1);
      expect(point(180).x).toBeCloseTo(x, 3);
      expect(fit()).toBeLessThan(1e-6);
    },
  );
  it('fits two opaque draw calls per pass and the resident geometry budget', () => {
    let bytes = 0,
      triangles = 0;
    const calls = lane.root.getObjectsByProperty('isMesh', true).filter(mesh);
    expect(calls).toHaveLength(2);
    for (const node of calls) {
      expect(node.castShadow && node.receiveShadow).toBe(true);
      if (Array.isArray(node.material)) throw new Error('Unexpected submaterial');
      expect(node.material.transparent).toBe(false);
      const g = node.geometry;
      for (const attribute of Object.values(g.attributes)) bytes += attribute.array.byteLength;
      bytes += g.index!.array.byteLength;
      let instances = 1;
      if (batch(node)) {
        bytes += node.instanceMatrix.array.byteLength;
        instances = node.count;
      }
      triangles += (instances * g.index!.count) / 3;
    }
    expect(bytes).toBeLessThan(352 * 1024);
    expect(triangles).toBeLessThan(85000);
  });
});
