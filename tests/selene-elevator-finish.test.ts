import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as T from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createElevatorModel } from '@/plugins/sdk/orbital/elevator-model';
import { observationPort } from '@/plugins/sdk/orbital/elevator-model-trim';
import { bracePin, damperPin, damperOffset } from '@/plugins/sdk/orbital/elevator-linkage';
import {
  guidePort,
  railFace,
  railX,
  railZ,
  rollerLevels,
  wheelRadius,
} from '@/plugins/sdk/orbital/elevator-model-yard';
import { ElevatorRide, shuttersClosedAt } from '@/plugins/sdk/orbital/elevator-ride';
import {
  approachStart,
  elevatorChase,
  riderClearAt,
  windowArrival,
} from '@/plugins/sdk/orbital/elevator-chase';

describe('Selene passenger car at exterior scale', () => {
  const bag = new DisposableBag();
  const ctx: VehicleContext = {
    id: 'corona',
    bag,
    model: {
      scene: new T.Group(),
      animations: [],
      byName: new Map(),
      getNode: () => undefined,
      gltf: {} as Model['gltf'],
    },
    sampleElevation: () => 0,
    lighting: { sunElevation: 42, sunAzimuth: 109 },
    reduceFlashes: () => false,
  };
  const ride = new ElevatorRide('corona');
  let car: ReturnType<typeof createElevatorModel>;
  function locate(name: string) {
    const part = car.root.getObjectByName('Selene · ' + name);
    if (!part) throw new Error('Missing ' + name);
    return part;
  }

  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const ship = new T.Vector3();
    car = createElevatorModel(ctx);
    ride.board(ship);
    ride.depart();
    ride.advance(12, ship);
    car.animate(ride, true);
    car.root.updateMatrixWorld(true);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    bag.dispose();
  });

  it('leaves both rounded viewports clear all the way to the outer pressure seal', () => {
    const { y, z, halfHeight, halfWidth, pane } = observationPort;
    const glass = locate('observation glass');
    const outside = locate('elevator drive');
    for (const side of [-1, 1]) {
      for (const [u, v] of [
        [0, 0],
        [0, halfHeight - 0.025],
        [0, -halfHeight + 0.025],
        [halfWidth - 0.025, 0],
        [-halfWidth + 0.025, 0],
        [-halfWidth + 0.079, halfHeight - 0.079],
        [halfWidth - 0.079, -halfHeight + 0.079],
      ] as const) {
        const eye = new T.Vector3(side * 4, y + v, z + u);
        const ray = new T.Raycaster(eye, new T.Vector3(-side, 0, 0), 0, 4 - pane + 0.001);
        expect(ray.intersectObject(outside, true)).toHaveLength(0);
        expect(ray.intersectObject(glass)[0]?.point.x).toBeCloseTo(side * pane, 4);
      }
    }
  });

  it('meets each oblique stabilizer fork at the machined bearing face', () => {
    const casework = locate('passenger car fairings');
    const truck = locate('stabilizer forks');
    const { x, z, lower, upper } = guidePort;
    for (const y of [lower, upper]) {
      const face = new T.Vector3(x, y, z);
      const towardCabin = new T.Vector3(0, 0, 1);
      const fromTruck = new T.Raycaster(
        face.clone().addScaledVector(towardCabin, -0.25),
        towardCabin,
      );
      const pin = fromTruck.intersectObject(casework)[0]!;
      expect(pin.point.distanceTo(face)).toBeLessThan(0.0001);
      const fromCar = new T.Raycaster(
        face.clone().addScaledVector(towardCabin, 0.05),
        towardCabin.clone().negate(),
      );
      const seat = fromCar.intersectObject(truck)[0]!;
      expect(seat.point.z - pin.point.z).toBeGreaterThan(0);
      expect(seat.point.z - pin.point.z).toBeLessThan(0.014);
    }
  });

  it('keeps the badge halves on their own leaves and the seal uninterrupted', () => {
    const casework = locate('passenger car fairings');
    const sample = (x: number) => {
      const ray = new T.Raycaster(new T.Vector3(x, 1.759, 4), new T.Vector3(0, 0, -1));
      return ray.intersectObject(casework)[0]!.point.z;
    };
    for (const x of [-0.056, 0.056]) expect(sample(x) - sample(0)).toBeGreaterThan(0.055);
  });

  it('closes the emergency grip with an uninterrupted metal ferrule', () => {
    const station = locate('cabin structure');
    for (const dx of [-0.018, 0, 0.018]) {
      for (const dz of [-0.018, 0, 0.018]) {
        const origin = new T.Vector3(-1.122 + dx, 1.037, 1.623 + dz);
        const ray = new T.Raycaster(origin, new T.Vector3(0, 1, 0));
        const hit = ray.intersectObject(station, true)[0]!;
        expect(hit.point.y).toBeCloseTo(1.109, 4);
        const metal = (hit.object as T.Mesh).geometry.getAttribute('finish').getY(hit.face!.a);
        expect(metal).toBeGreaterThan(0.4);
      }
    }
  });

  it('captures each inclined strut on a pin seated in its traction yoke', () => {
    const yoke = locate('traction frames');
    for (const s of [-1, 1]) {
      for (const d of [-1, 1]) {
        for (const level of rollerLevels) {
          const m = level < 1 ? 1 : -1;
          const y = level + 0.555 * m;
          const z = railZ + d * (wheelRadius + railFace - 0.226);
          const ray = new T.Raycaster(new T.Vector3(4 * s, y, z), new T.Vector3(-s, 0, 0));
          const hits = ray.intersectObject(yoke).map((h) => s * h.point.x - railX);
          expect(hits[0]).toBeCloseTo(0.492, 4);
          expect(hits.some((h) => Math.abs(h - 0.451) < 0.001)).toBe(true);
          expect(hits.some((h) => h > 0.384 && h < 0.426)).toBe(true);
          expect(hits.some((h) => Math.abs(h - 0.253) < 0.001)).toBe(true);
        }
      }
    }
  });

  it('carries each arm and damper between two cheeks clear of the stationary journal', () => {
    const frame = locate('traction frames');
    for (const level of rollerLevels) {
      const m = level < 1 ? 1 : -1;
      const tilt = Math.atan2(0.226, 0.555);
      for (const s of [-1, 1]) {
        for (const d of [-1, 1]) {
          const hub = new T.Vector3(
            (railX + 0.352) * s,
            level,
            railZ + d * (railFace + wheelRadius),
          );
          for (const [direction, reach, face] of [
            [new T.Vector3(0, m * Math.cos(tilt), -d * Math.sin(tilt)), bracePin, 0.036],
            [
              new T.Vector3(0, m * damperPin, d * damperOffset).normalize(),
              Math.hypot(damperPin, damperOffset),
              0.03,
            ],
          ] as const) {
            const pin = hub.clone().addScaledVector(direction, reach);
            const ray = new T.Raycaster(pin.clone().setX(4 * s), new T.Vector3(-s, 0, 0));
            const faces = ray.intersectObject(frame).map((h) => s * (h.point.x - pin.x));
            for (const sign of [-1, 1]) {
              for (const x of [face - 0.005, face, face + 0.018, face + 0.038]) {
                expect(faces.some((hit) => Math.abs(hit - sign * x) < 0.0005)).toBe(true);
              }
            }
            const throat = new T.Raycaster(hub, direction, 0.18, reach);
            const shells = throat.intersectObject(frame).map((h) => h.distance);
            expect(shells[0]).toBeCloseTo(0.191, 3);
            expect(shells.some((hit) => hit > 0.192 && hit < 0.203)).toBe(false);
            expect(shells.some((hit) => hit >= 0.203 && hit < 0.209)).toBe(true);
          }
        }
      }
    }
  });

  it('recesses the underside louvers between a rolled rim and a closed plenum', () => {
    const skin = locate('passenger car fairings');
    for (const s of [-1, 1]) {
      for (const d of [-1, 1]) {
        function height(x: number, offset = 0) {
          const from = new T.Vector3(x * s, -1.6, 0.076 + d * (1.579 + offset));
          const ray = new T.Raycaster(from, new T.Vector3(0, 1, 0));
          return ray.intersectObject(skin)[0]!.point.y;
        }
        const rim = height(1.672),
          blade = height(1.44),
          throat = height(1.44, 0.0595);
        expect(rim).toBeCloseTo(-0.325, 3);
        expect(rim).toBeLessThan(blade - 0.01);
        expect(throat).toBeGreaterThan(blade + 0.027);
        expect(throat).toBeLessThan(-0.211);
      }
    }
  });

  it('folds the coachroof skin around four recessed vent trays', () => {
    const fairings = locate('passenger car fairings');
    for (const s of [-1, 1]) {
      for (const d of [-1, 1]) {
        const height = (x: number, offset = 0) => {
          const from = new T.Vector3(s * x, 4, 0.076 + d * (1.756 + offset));
          const ray = new T.Raycaster(from, new T.Vector3(0, -1, 0));
          return ray.intersectObject(fairings)[0]!.point.y;
        };
        const tray = height(1.307, 0.031);
        const vane = height(1.307);
        const flange = height(1.704);
        expect(tray).toBeCloseTo(3.0875, 3);
        expect(vane - tray).toBeGreaterThan(0.024);
        expect(flange - vane).toBeGreaterThan(0.019);
        expect(height(1.793)).toBeCloseTo(3.158, 3);
      }
    }
  });

  it('threads the window on the free shoulder, rejoining eye level after the rider leaves frame', () => {
    const chase = elevatorChase();
    const camera = new T.PerspectiveCamera(55, 1440 / 700);
    const foot = new T.Vector3();
    const forward = new T.Vector3();
    const { radius, halfWidth, pane, z: mid } = observationPort;
    const margins = { helmet: Infinity, glass: Infinity, behind: Infinity };
    chase.reset();
    for (const x of [-1.66, -1.12, -0.5, 0, 0.55, 1.12, 1.42, 1.66]) {
      for (const z of [-1.64, -0.73, mid, -0.17, 0.3, 0.54, 1.21]) {
        foot.set(x, 0, z);
        for (let i = 0; i <= 226; i++) {
          const t = approachStart + ((riderClearAt - approachStart) * i) / 226;
          chase.frame(camera, t, foot);
          const eye = camera.position;
          const distance = Math.hypot(x - eye.x, z - eye.z);
          margins.helmet = Math.min(margins.helmet, distance);
          if (Math.abs(eye.x + pane) < 0.24)
            margins.glass = Math.min(margins.glass, halfWidth - radius - Math.abs(eye.z - mid));
        }
        const helmet = new T.Vector3(x, 1.617, z).sub(camera.position);
        margins.behind = Math.min(margins.behind, -helmet.dot(camera.getWorldDirection(forward)));
        chase.frame(camera, windowArrival, foot);
        expect(camera.position.z).toBeCloseTo(mid, 6);
        expect(camera.position.x).toBeCloseTo(1.12, 6);
      }
    }
    expect(margins.helmet).toBeGreaterThan(0.66);
    expect(margins.glass).toBeGreaterThan(0.26);
    expect(margins.behind).toBeGreaterThan(0.038);
  });

  it('keeps the guide wheels visible across the dolly transition until the shades close', () => {
    const drive = locate('elevator drive');
    const trip = new ElevatorRide('corona');
    const ship = new T.Vector3();
    trip.board(ship);
    trip.depart();
    const t = windowArrival - 0.08;
    trip.advance(t, ship);
    car.animate(trip, true);
    trip.advance(0.16, ship);
    car.animate(trip);
    expect(drive.parent === car.root).toBe(true);
    trip.advance(shuttersClosedAt - windowArrival, ship);
    car.animate(trip);
    expect(drive.parent).toBeNull();
    car.animate(ride, true);
  });

  it('attaches drive hardware only for exterior views and reuses it across returns', () => {
    const drive = locate('elevator drive');
    const count = drive.children.length;
    car.animate(ride);
    expect(drive.parent).toBeNull();
    car.animate(ride, true);
    expect(locate('elevator drive')).toBe(drive);
    expect(drive.children.length).toBe(count);
  });
});
