import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  Raycaster,
  Triangle,
  Vector3,
} from 'three/webgpu';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import skypark from '@/plugins/builtin/skypark/manifest';
import { buildShip } from '@/plugins/builtin/skypark/nadir';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { at } from '@/plugins/builtin/skypark/nadir-apron-layout';
import { polar } from '@/plugins/builtin/skypark/nadir-frame';
import { fanAngle, fans, orbit, rotorRadius, sector } from '@/plugins/builtin/skypark/nadir-lift';
import { poolBerths, depthBerths } from '@/plugins/builtin/skypark/pool-berths';
import {
  apertures,
  sill,
  windowTop,
  wingPost,
  wingRake,
} from '@/plugins/sdk/pool/shell-dimensions';
import { axis, bed, bore, ledge, shoulder } from '@/plugins/sdk/pool/shaft-parts';
import type { Model, VehiclePose } from '@/plugins/sdk';
import { checkChaseFraming } from './skypark-chase';
import { indexStaticRaycasts } from './static-raycasts';

function shell() {
  const bag = new DisposableBag();
  const { exterior, animate } = buildShip({
    id: 'nadir',
    layout,
    bag,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
    lighting: { sunElevation: 27, sunAzimuth: 145 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
  });
  exterior.updateMatrixWorld(true);
  indexStaticRaycasts(exterior);
  return { exterior, animate, dispose: () => bag.dispose() };
}

function controlRoomAndDecks() {
  const eye = new Vector3().fromArray(layout.eye);
  const rooms = [
    new Box3(new Vector3(-5.95, -1.73, -5.72), new Vector3(5.95, 2.05, 2.34)).translate(eye),
  ];
  for (const berth of [poolBerths.nadir, depthBerths.nadir]) {
    const placement = new Matrix4()
      .makeRotationY(berth.yaw)
      .setPosition(new Vector3().fromArray(berth.origin));
    const clear = (low: [number, number, number], high: [number, number, number]) => {
      rooms.push(new Box3(new Vector3(...low), new Vector3(...high)).applyMatrix4(placement));
    };
    clear([-7.29, 0, -10.1], [7.29, 5.53, 10]);
    clear([-4.1, -1.61, -9.23], [4.1, 0, 6.23]);
    clear([-1.2, 0.02, 10.23], [1.2, 2.72, 12.8]);
    clear([-1.2, 0.02, 10.72], [14, 2.72, 13.25]);
    clear([-100, sill, apertures[0][0]], [-7.16, 4, apertures[2][1]]);
    if (berth === poolBerths.nadir) {
      clear([-3.8, -1500, -9], [3.8, 0, 6]);
      continue;
    }
    clear([-7.62, -6, axis - 7.62], [7.62, ledge, axis + 7.62]);
    const slices = 32;
    const step = Math.PI / (2 * slices);
    for (let i = 0; i < slices; i++) {
      const x = bore * Math.sin((i + 1) * step),
        z = bore * Math.cos(i * step);
      clear([-x, bed - 1.08, axis - z], [x, -6, axis + z]);
    }
    clear([-100, bed, axis - 1.74], [-bore, shoulder, axis + 1.74]);
  }
  for (const { origin, yawRad } of layout.exits) {
    const forward = new Matrix4()
      .makeRotationY(yawRad)
      .setPosition(new Vector3().fromArray(origin));
    rooms.push(
      new Box3(new Vector3(-3.5, 0.03, -45), new Vector3(3.5, 4, -0.325)).applyMatrix4(forward),
    );
  }
  return rooms;
}

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

function penetrations(
  { exterior }: ReturnType<typeof shell>,
  rooms: Box3[],
  local = new Matrix4(),
) {
  const triangle = new Triangle(),
    bounds = new Box3(),
    instance = new Matrix4(),
    world = new Matrix4();
  const hits = new Set<string>();
  exterior.traverse((node) => {
    if (!isMesh(node) || node.parent !== exterior) return;
    const position = node.geometry.getAttribute('position'),
      indices = node.geometry.getIndex()!;
    for (let n = 0; n < (node instanceof InstancedMesh ? node.count : 1); n++) {
      if (node instanceof InstancedMesh) node.getMatrixAt(n, instance);
      else instance.identity();
      world.multiplyMatrices(node.matrixWorld, instance).premultiply(local);
      for (let i = 0; i < indices.count; i += 3) {
        triangle.a.fromBufferAttribute(position, indices.getX(i)).applyMatrix4(world);
        triangle.b.fromBufferAttribute(position, indices.getX(i + 1)).applyMatrix4(world);
        triangle.c.fromBufferAttribute(position, indices.getX(i + 2)).applyMatrix4(world);
        bounds
          .makeEmpty()
          .expandByPoint(triangle.a)
          .expandByPoint(triangle.b)
          .expandByPoint(triangle.c);
        for (const room of rooms)
          if (room.intersectsBox(bounds) && room.intersectsTriangle(triangle)) hits.add(node.name);
      }
    }
  });
  return [...hits];
}

const pose: VehiclePose = {
  dt: 1 / 60,
  elapsed: 0,
  weather: 'golden-cumulus',
  cameraMode: 'chase',
  speedMps: 80,
  verticalSpeedMps: 0,
  pitchRad: 0.07,
  bankRightRad: -0.12,
  throttle: 0.64,
  roll: 0,
  pitch: 0,
  yaw: 0,
  cycle: undefined,
};

describe('Nadir working apertures', () => {
  let craft: ReturnType<typeof shell>;
  beforeAll(() => {
    craft = shell();
  });
  afterAll(() => craft.dispose());

  checkChaseFraming('nadir', () => craft.exterior);

  it('matches the registered airframe span and keeps normals defined at the open wells', () => {
    const bounds = new Box3().setFromObject(craft.exterior, true);
    expect(bounds.max.x - bounds.min.x).toBeCloseTo(skypark.vehicles.nadir.span, 2);
    const normal = new Vector3();
    craft.exterior.traverse((node) => {
      if (!isMesh(node)) return;
      const normals = node.geometry.getAttribute('normal');
      for (let i = 0; i < normals.count; i++) {
        const length = normal.fromBufferAttribute(normals, i).lengthSq();
        if (!(Math.abs(length - 1) < 0.002))
          throw Error(node.name + ' has a singular normal at ' + i);
      }
    });
  });

  it("keeps the three shipyards' central taxiways open from the doors to the lip", () => {
    const lane = new Box3(new Vector3(-35, 793.05, -941), new Vector3(35, 848, -751));
    for (let i = 0; i < fans; i++) {
      const basis = new Matrix4().makeRotationY((i + 0.5) * sector);
      expect(penetrations(craft, [lane], basis)).toEqual([]);
    }
  });

  it('rests the shuttle and tow tractors on each apron and preserves clamp clearance', () => {
    const floor = craft.exterior.getObjectByName('Hangar deck')!;
    const tire = craft.exterior.getObjectByName('Recesses')!;
    const up = new Vector3(0, 1, 0);
    const above = new Raycaster(new Vector3(), up.clone().negate(), 0, 3);
    const below = new Raycaster(new Vector3(), up, 0, 3);
    const wheels = [];
    for (const sign of [-1, 1]) {
      wheels.push(at(19.18, 0, 0.37 * sign));
      for (const x of [4.58, 5.42]) for (const u of [-3.93, -1.89]) wheels.push(at(u, 0, sign * x));
    }
    for (let i = 0; i < fans; i++) {
      const a = (i + 0.5) * sector;
      for (const wheel of wheels) {
        const origin = polar(a, wheel);
        above.ray.origin.copy(origin).setY(794);
        below.ray.origin.copy(origin).setY(791);
        const ground = above.intersectObject(floor, false)[0]?.point.y;
        expect(ground).toBeCloseTo(792.52, 3);
        expect(below.intersectObject(tire, false)[0]?.point.y).toBeCloseTo(ground!, 3);
      }
      for (const [r, x] of [
        [862, -151],
        [854, 131],
      ] as const) {
        for (const offset of [-3.78, -1.82, 3.59]) {
          for (const side of [-2.293, 2.293]) {
            below.ray.origin.copy(polar(a, [r + offset, 791, x + side]));
            expect(below.intersectObject(tire, false)[0]?.point.y).toBeCloseTo(792.52, 3);
          }
        }
      }
      const sightline = new Raycaster(polar(a, [840, 804, -78]), up, 0, 12);
      const pad = sightline.intersectObjects(craft.exterior.children, false)[0];
      expect(pad?.point.y).toBeGreaterThan(810);
      expect(pad?.point.y).toBeLessThan(815);
    }
  });

  it('holds the aluminium nacelle lip within four millimetres between adjacent stations', () => {
    const view = craft.exterior.getObjectByName('Machined edges')!;
    for (const sign of [-1, 1]) {
      const center = polar(sector * 1.5, at(2.423, -3.51, 10.6 * sign));
      for (const fraction of [0, 0.5, 1]) {
        const t = (fraction * Math.PI) / 24;
        const rim = polar(
          sector * 1.5,
          at(2.423, -3.51 + 1.735 * Math.sin(t), 10.6 * sign + 1.843 * Math.cos(t)),
        );
        const normal = rim.clone().sub(center).normalize();
        const cast = new Raycaster(
          rim.clone().addScaledVector(normal, 0.2),
          normal.negate(),
          0,
          0.3,
        );
        const result = cast.intersectObject(view, false)[0]!;
        expect(Math.abs(result.distance - 0.2)).toBeLessThan(0.0042);
      }
    }
  });

  it('keeps the control room, both activities, the shafts and the exits free of outer plating', () => {
    expect(penetrations(craft, controlRoomAndDecks())).toEqual([]);
    for (const [name, berth] of [
      ['Panorama pool shell', poolBerths.nadir],
      ['Dive shaft shell', depthBerths.nadir],
    ] as const) {
      const room = craft.exterior.getObjectByName(name)!;
      expect(room.position.toArray()).toEqual(berth.origin);
      expect(room.rotation.y).toBe(berth.yaw);
      expect(new Vector3(-1, 0, 0).transformDirection(room.matrixWorld).z).toBeCloseTo(-1, 6);
    }
  });

  it('aligns three recessed windows on each outward wall and seals the opposite wall', () => {
    for (const name of ['Panorama pool shell', 'Dive shaft shell']) {
      const group = craft.exterior.getObjectByName(name)!;
      const paneAt = (x: number, y: number, z: number) => {
        const start = group.localToWorld(new Vector3(x, y, z));
        const dir = group
          .localToWorld(new Vector3(0, y, z))
          .sub(start)
          .normalize();
        const hit = new Raycaster(start, dir, 0, 6).intersectObject(group)[0];
        if (!hit || !isMesh(hit.object) || Array.isArray(hit.object.material))
          throw Error('Open pressure wall on ' + name);
        return { glass: hit.object.material.transparent, x: group.worldToLocal(hit.point).x };
      };
      for (const [min, max] of apertures) {
        const z = (min + max) / 2;
        const front = paneAt(-10, 2, z);
        expect(front.glass).toBe(true);
        expect(front.x).toBeCloseTo(-7.16, 3);
        expect(paneAt(-10, sill + 0.06, z).glass).toBe(true);
        expect(paneAt(10, 2, z).glass).toBe(false);
        expect(paneAt(-10, sill - 0.1, z).glass).toBe(false);
        expect(paneAt(-10, windowTop(5.3) + 0.1, z).glass).toBe(false);
        expect(paneAt(-10, 2, min - 0.2).glass).toBe(false);
        expect(paneAt(-10, 2, max + 0.2).glass).toBe(false);
      }
      const post = (apertures[1][1] + apertures[2][0]) / 2;
      for (const z of [-post, post]) {
        const out = new Vector3(-1, 0, 0).applyQuaternion(group.quaternion);
        for (const y of [0.5, 3.5]) {
          const origin = group.localToWorld(new Vector3(0, y, z));
          const hit = new Raycaster(origin, out).intersectObject(group)[0]!;
          expect(group.worldToLocal(hit.point).x).toBeCloseTo(
            wingPost.anchor + wingPost.depth + (y * wingRake('nadir')) / wingPost.height,
            3,
          );
        }
      }
    }
  });

  it('passes air through both stages and turns the rotors in opposite directions', () => {
    const blades = craft.exterior.getObjectByName('Lift fans');
    if (!(blades instanceof InstancedMesh)) throw Error('Missing lift system');
    expect(blades.count).toBe(2 * fans);
    const fixed = craft.exterior.children.filter((o) => o !== blades);
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 230);
    for (let i = 0; i < fans; i++) {
      const angle = fanAngle(i);
      const radial = new Vector3(Math.sin(angle), 0, -Math.cos(angle));
      const intake = new Raycaster(
        radial.clone().multiplyScalar(946).setY(953),
        radial.clone().negate(),
        0,
        310,
      );
      expect(intake.intersectObjects(fixed, true).map((hit) => hit.object.name)).toEqual([]);
      for (let vane = 0; vane < 6; vane++) {
        const phi = ((vane + 0.5) * Math.PI) / 3 + 0.2;
        for (const offset of [0.37, 0.92]) {
          const r = rotorRadius * offset;
          ray.ray.origin
            .set(Math.sin(phi) * r, 954, -orbit - Math.cos(phi) * r)
            .applyAxisAngle(new Vector3(0, 1, 0), -angle);
          expect(ray.intersectObjects(fixed, true).map((hit) => hit.object.name)).toEqual([]);
        }
      }
    }
    const rotor = new Matrix4();
    const phase = (i: number) => {
      blades.getMatrixAt(i, rotor);
      return Math.atan2(-rotor.elements[2], rotor.elements[0]);
    };
    const first = phase(0),
      second = phase(fans);
    craft.animate!(pose);
    expect(phase(0) - first).toBeGreaterThan(0);
    expect(phase(0) - first).toBeCloseTo(second - phase(fans), 6);
    const frozen = phase(0);
    craft.animate!({ ...pose, dt: 0 });
    expect(phase(0)).toEqual(frozen);
  });

  it('stabilises the survey optics against pitch and bank without rolling the housing', () => {
    const mount = craft.exterior.getObjectByName('Stabilised nadir telescope')!;
    const aim = new Vector3();
    for (const pitchRad of [-0.07, 0, 0.07])
      for (const bankRightRad of [-0.122, 0, 0.122]) {
        craft.exterior.rotation.set(pitchRad, 0.61, -bankRightRad, 'YXZ');
        craft.animate!({ ...pose, pitchRad, bankRightRad });
        mount.updateWorldMatrix(true, false);
        aim.set(0, -1, 0).transformDirection(mount.matrixWorld);
        expect(aim.y).toBeCloseTo(-1, 10);
      }
    craft.exterior.rotation.set(0, 0, 0);
    craft.animate!({ ...pose, pitchRad: 0, bankRightRad: 0 });
    craft.exterior.updateMatrixWorld(true);
  });
});
