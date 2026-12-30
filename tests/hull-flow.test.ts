import { DisposableBag } from '@engine/core/disposable';
import {
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  Quaternion,
  type Texture,
  TextureNode,
  Vector3,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished } from 'vitest';
import { attachHullFlow, flowState, slipstreamLayer } from '@/plugins/builtin/skypark/hull-flow';
import { eddyScaleM, hullFlowShape } from '@/plugins/builtin/skypark/hull-flow-paths';
import { nacelleAngle, radial } from '@/plugins/builtin/skypark/corona-geometry';
import { auxiliaries } from '@/plugins/builtin/skypark/sky-gate-outriggers';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import { speedLimitsKmh } from '@/plugins/builtin/skypark/motion';
import type { ShipId } from '@/plugins/builtin/skypark/spec';
import type { VehiclePose } from '@/plugins/sdk';

const lighting = { sunElevation: 24, sunAzimuth: 80 };
const neutral = new Quaternion();
const ships: ShipId[] = ['corona', 'nadir', 'sky-gate'];

function flight(id: ShipId): VehiclePose {
  return {
    dt: 1 / 60,
    elapsed: 4,
    weather: 'golden-cumulus',
    cameraMode: 'chase',
    speedMps: speedLimitsKmh(id).cruise / 3.6,
    verticalSpeedMps: 0,
    pitchRad: 0,
    bankRightRad: 0,
    throttle: 0.7,
    roll: 0,
    pitch: 0,
    yaw: 0,
    cycle: undefined,
  };
}

describe.each(ships)('%s atmospheric flow', (id) => {
  it('advects by actual travel even when changing thrust, frame rate, or pausing', () => {
    const a = flowState({ id, lighting }),
      b = flowState({ id, lighting });
    const pose = flight(id);
    for (let i = 0; i < 60; i++) a.advance(pose, neutral);
    for (let i = 0; i < 10; i++) b.advance({ ...pose, dt: 0.1 }, neutral);
    expect(a.drive.x).toBeCloseTo(b.drive.x, 8);
    const meters = () => a.drive.x * 8 * eddyScaleM[id];
    expect(meters()).toBeCloseTo(pose.speedMps);
    a.advance({ ...pose, dt: 0 }, neutral);
    expect(meters()).toBeCloseTo(pose.speedMps);
    a.advance({ ...pose, speedMps: pose.speedMps * 0.5, dt: 1 }, neutral);
    expect(meters()).toBeCloseTo(1.5 * pose.speedMps);
    a.advance({ ...pose, speedMps: 0 }, neutral);
    expect(a.drive.y).toBe(0);
  });

  it('resolves weather wind in ship axes and responds to banking and climbing', () => {
    const airflow = { wind: { x: 12, z: 0 }, visible: true, cloudCoverage: 0.53 };
    const flow = flowState({ id, airflow, lighting });
    const pose = flight(id);
    flow.advance(pose, neutral);
    expect(flow.drive.z).toBeCloseTo(12 / pose.speedMps, 5);
    const strength = flow.drive.y;
    flow.advance(pose, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI));
    expect(flow.drive.z).toBeCloseTo(-12 / pose.speedMps, 5);
    expect(flow.wake.x).toBeGreaterThan(0);
    const heading = flow.wake.x;
    flow.advance({ ...pose, dt: 0 }, neutral);
    expect(flow.wake.x).toBe(heading);
    flow.advance(
      { ...pose, dt: 2 },
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI),
    );
    expect(flow.wake.x).toBeLessThan(0);
    airflow.wind.x = 0;
    flow.advance({ ...pose, bankRightRad: 0.11, verticalSpeedMps: 20 }, neutral);
    expect(flow.drive.z).toBeGreaterThan(0);
    expect(flow.drive.w).toBeLessThan(0);
    expect(flow.drive.y).toBeGreaterThan(strength);
  });

  it('follows changing cover and daylight instead of emitting a constant luminous trail', () => {
    const airflow = { wind: { x: 0, z: 0 }, visible: true, cloudCoverage: 1 };
    const sun = { ...lighting };
    const flow = flowState({ id, airflow, lighting: sun });
    const pose = flight(id);
    flow.advance(pose, neutral);
    const damp = flow.drive.y,
      day = flow.tint.length();
    airflow.cloudCoverage = 0;
    flow.advance(pose, neutral);
    expect(flow.drive.y).toBeGreaterThan(damp * 0.9);
    flow.advance({ ...pose, dt: 1 }, neutral);
    expect(flow.drive.y).toBeLessThan(damp * 0.5);
    sun.sunElevation = -30;
    flow.advance({ ...pose, dt: 1, weather: 'sky-clear' }, neutral);
    expect(flow.drive.y).toBeLessThan(damp * 0.1);
    expect(flow.tint.length()).toBeLessThan(day * 0.1);
  });

  it('uses depth-tested soft passes over both shoulders and releases all GPU resources', () => {
    const bag = new DisposableBag();
    onTestFinished(() => bag.dispose());
    const airflow = { wind: { x: 0, z: 0 }, visible: true, cloudCoverage: 0.5 };
    const root = new Group();
    const update = attachHullFlow(root, { id, airflow, bag, lighting });
    const mesh = root.children.find((child): child is Mesh => child instanceof Mesh);
    if (!mesh || Array.isArray(mesh.material)) throw Error('Expected a single condensation pass');
    const pose = flight(id);
    update(pose, true);
    expect(mesh.visible).toBe(true);
    expect(mesh.material.depthTest).toBe(true);
    expect(mesh.material.depthWrite).toBe(false);
    expect(mesh.castShadow).toBe(false);
    update({ ...pose, cameraMode: 'cockpit' }, true);
    expect(mesh.visible).toBe(false);
    const lens = new Group();
    lens.layers.enable(slipstreamLayer);
    update({ ...pose, cameraMode: 'cockpit' }, true, true);
    expect(mesh.visible).toBe(true);
    expect(mesh.layers.test(root.layers)).toBe(false);
    expect(mesh.layers.test(lens.layers)).toBe(true);
    update(pose, true);
    expect(mesh.layers.test(root.layers)).toBe(true);
    update(pose, false);
    expect(mesh.visible).toBe(false);
    airflow.visible = false;
    update(pose, true, true);
    expect(mesh.visible).toBe(false);
    update(pose, true);
    expect(mesh.visible).toBe(false);
    let disposed = 0;
    mesh.geometry.addEventListener('dispose', () => disposed++);
    mesh.material.addEventListener('dispose', () => disposed++);
    bag.dispose();
    expect(disposed).toBe(2);
  });

  it('keeps each mirrored streamline continuous and fades out at both ends', () => {
    const g = hullFlowShape(id);
    onTestFinished(() => g.dispose());
    const p = g.getAttribute('position'),
      band = g.getAttribute('flowBand'),
      density = g.getAttribute('flowDensity');
    const sides = new Set<number>();
    let maxEndpoint = 0,
      maxError = 0,
      minTravelZ = Infinity;
    for (let i = 0; i < p.count; i += 2) {
      sides.add(Math.sign(p.getX(i)));
      const previous = i - 2,
        next = i + 2;
      if (i === 0 || band.getX(i) === 0 || next >= p.count || band.getX(next) === 0)
        maxEndpoint = Math.max(maxEndpoint, density.getZ(i));
      if (band.getX(i) > 0) {
        const travel = band.getX(i) - band.getX(previous);
        const chord = Math.hypot(
          p.getX(i) - p.getX(previous),
          p.getY(i) - p.getY(previous),
          p.getZ(i) - p.getZ(previous),
        );
        maxError = Math.max(maxError, Math.abs(chord / travel - 1));
        minTravelZ = Math.min(minTravelZ, p.getZ(i) - p.getZ(previous));
      }
    }
    expect(sides).toEqual(new Set([-1, 1]));
    expect(maxEndpoint).toBe(0);
    expect(maxError).toBeLessThan(0.05);
    expect(minTravelZ).toBeGreaterThan(0);
  });

  it('keeps each stream narrow and lets it dilute a short distance downwind', () => {
    const g = hullFlowShape(id);
    onTestFinished(() => g.dispose());
    const p = g.getAttribute('position'),
      axis = g.getAttribute('flowAxis'),
      band = g.getAttribute('flowBand'),
      density = g.getAttribute('flowDensity');
    const [reach, radius] = (
      { 'sky-gate': [900, 27], corona: [230, 9], nadir: [460, 12] } as const
    )[id];
    const released = new Set<number>();
    let width = 0,
      spread = Infinity,
      peak = 0;
    for (let i = 0; i < p.count; i += 2) {
      if (band.getX(i) === 0) {
        width = axis.getW(i);
        peak = 0;
      }
      peak = Math.max(peak, density.getZ(i));
      expect(band.getX(i)).toBeLessThan(reach);
      expect(Math.max(axis.getW(i), band.getZ(i))).toBeLessThan(radius);
      if (band.getW(i) > 0 && density.getZ(i) > 0.05 && density.getZ(i) < peak * 0.5) {
        spread = Math.min(spread, axis.getW(i) / width);
        released.add(Math.sign(p.getX(i)));
      }
    }
    expect(released).toEqual(new Set([-1, 1]));
    expect(spread).toBeGreaterThan(1);
  });
});

function stations(id: ShipId) {
  const g = hullFlowShape(id);
  onTestFinished(() => g.dispose());
  const p = g.getAttribute('position'),
    band = g.getAttribute('flowBand');
  const starts: Vector3[] = [];
  const points: Vector3[] = [];
  for (let i = 0; i < p.count; i += 2) {
    if (p.getX(i) < 0) continue;
    const point = new Vector3().fromBufferAttribute(p, i);
    points.push(point);
    if (band.getX(i) === 0) starts.push(point);
  }
  return { starts, points };
}

it('anchors Sky Gate to the two bypass outlets and the trailing corner of the wingtip', () => {
  const { starts, points } = stations('sky-gate');
  expect(starts).toHaveLength(auxiliaries.length + 1);
  for (const [x, y, z, r] of auxiliaries) {
    const outlet = starts.find((p) => Math.abs(p.z - z - 1.48 * r) < 0.01);
    if (!outlet) throw Error('Missing auxiliary lip');
    const offset = Math.hypot(outlet.x - spanX(x), outlet.y - y);
    expect(offset).toBeGreaterThan(0.75 * r);
    expect(offset).toBeLessThan(0.85 * r);
  }
  expect(starts).toContainEqual(new Vector3(2496, 538, 3690));
  expect(points.every((p) => p.x > 2400 && (p.y > 450 || p.y < -640))).toBe(true);
});

it('starts at the three lanes of the aft Corona banks, outside the solar crown', () => {
  const { starts, points } = stations('corona');
  expect(starts).toHaveLength(6);
  for (const bank of [2, 3])
    for (const lane of [-1, 0, 1]) {
      const exit = radial(nacelleAngle(bank), 1662.3, -7, lane * 48);
      expect(starts.some((p) => p.distanceTo(exit) < 0.01)).toBe(true);
    }
  expect(points.every((p) => p.y < 0 && Math.hypot(p.x, p.z) > 1662)).toBe(true);
});

it('leaves Nadir tangentially above the glazing without sweeping across the red disc', () => {
  const { starts, points } = stations('nadir');
  expect(starts).toHaveLength(1);
  for (const p of points) {
    expect(p.y).toBeGreaterThan(861);
    expect(p.y).toBeLessThan(894);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(910);
  }
  expect(points.at(-1)!.x).toBeGreaterThan(starts[0]!.x);
});

it.each(ships)(
  'drives %s displacement, shading and breakup from one field in a single draw',
  (id) => {
    const bag = new DisposableBag();
    onTestFinished(() => bag.dispose());
    const root = new Group();
    attachHullFlow(root, { id, lighting, bag });
    expect(root.children).toHaveLength(1);
    const mesh = root.children.find((child): child is Mesh => child instanceof Mesh);
    if (!(mesh?.material instanceof MeshBasicNodeMaterial))
      throw Error('Expected a single flow material');
    const { material } = mesh;
    expect(material.forceSinglePass).toBe(true);
    const maps = new Set<Texture>();
    for (const input of [material.positionNode, material.colorNode, material.opacityNode]) {
      let sampled = false;
      input?.traverse((node) => {
        if (node instanceof TextureNode) {
          sampled = true;
          maps.add(node.value);
        }
      });
      expect(sampled).toBe(true);
    }
    expect(maps.size).toBe(1);
  },
);
