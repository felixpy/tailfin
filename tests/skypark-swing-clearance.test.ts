import {
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Vector3,
  Raycaster,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { buildShip as corona } from '@/plugins/builtin/skypark/corona';
import { layout as rim } from '@/plugins/builtin/skypark/corona-layout';
import { buildShip as nadir } from '@/plugins/builtin/skypark/nadir';
import { layout as tower } from '@/plugins/builtin/skypark/nadir-layout';
import { buildShip as skyGate } from '@/plugins/builtin/skypark/sky-gate';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import { halfChannel } from '@/plugins/builtin/skypark/sky-gate-span';
import { far, half, rim as floor } from '@/plugins/builtin/skypark/bungee-bed';
import { swingRig } from '@/plugins/builtin/skypark/swing-rig';
import { bankX, plunge } from '@/plugins/builtin/skypark/swing-motion';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { useStaticShip } from './skypark-chase';

const decks = [
  { id: 'sky-gate', layout: gate, build: skyGate },
  { id: 'corona', layout: rim, build: corona },
  { id: 'nadir', layout: tower, build: nadir },
] as const;

const stride = 256 * 3;
const batches = new WeakMap<BufferGeometry, Box3[]>();

function obstaclesIn(exterior: Object3D, frame: Group, box: Box3) {
  const inverse = frame.matrixWorld.clone().invert();
  const local = new Matrix4(),
    bounds = new Box3(),
    point = new Vector3();
  const obstacles = new Set<string>();
  const isMesh = (node: Object3D): node is Mesh => node instanceof Mesh;
  function examine(mesh: Mesh) {
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!bounds.copy(geo.boundingBox!).applyMatrix4(local).intersectsBox(box)) return;
    const pts = geo.getAttribute('position'),
      index = geo.getIndex();
    const n = index?.count ?? pts.count;
    const vertex = (i: number) => point.fromBufferAttribute(pts, index ? index.getX(i) : i);
    let boxes = batches.get(geo);
    if (!boxes) {
      boxes = [];
      for (let i = 0; i < n; i += stride) {
        const block = new Box3();
        const end = Math.min(i + stride, n);
        for (let j = i; j < end; j++) block.expandByPoint(vertex(j));
        boxes.push(block);
      }
      batches.set(geo, boxes);
    }
    for (let start = 0; start < n; start += stride) {
      const block = boxes[start / stride]!;
      if (!bounds.copy(block).applyMatrix4(local).intersectsBox(box)) continue;
      const end = Math.min(start + stride, n);
      for (let i = start; i < end; i += 3) {
        bounds.makeEmpty();
        for (let j = 0; j < 3; j++) bounds.expandByPoint(vertex(i + j).applyMatrix4(local));
        if (!box.intersectsBox(bounds)) continue;
        obstacles.add(
          mesh.name +
            ' / ' +
            mesh.parent?.name +
            ' @ ' +
            bounds.getCenter(point).toArray().map(Math.round).join('/'),
        );
        return;
      }
    }
  }
  const base = new Matrix4(),
    instance = new Matrix4();
  exterior.traverseVisible((mesh) => {
    if (!isMesh(mesh)) return;
    base.multiplyMatrices(inverse, mesh.matrixWorld);
    if (mesh instanceof InstancedMesh) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, instance);
        local.multiplyMatrices(base, instance);
        examine(mesh);
      }
    } else {
      local.copy(base);
      examine(mesh);
    }
  });

  return [...obstacles];
}

function useShip(source: (typeof decks)[number]) {
  return useStaticShip(source, { sunElevation: 17, sunAzimuth: 33 });
}

describe('sky-gate clearance', () => {
  const fixture = useShip(decks[0]);

  it('anchors both Sky Gate galleries to the inner walls and clears the launch and trampoline volumes', () => {
    const { exterior } = fixture();
    expect(gate.exits.map(({ origin }) => origin[0])).toEqual([-halfChannel, halfChannel]);
    for (const exit of gate.exits) {
      const deck = new Group();
      deck.position.fromArray(exit.origin);
      deck.rotation.y = exit.yawRad;
      deck.updateMatrixWorld(true);
      const lip = deck.localToWorld(new Vector3(0, 0.96, -11.52));
      const inward = new Vector3(0, 0, 1).transformDirection(deck.matrixWorld);
      const skin = new Raycaster(lip, inward).intersectObject(exterior, true)[0];
      expect(skin?.distance, exit.label).toBeCloseTo(11.52, 3);
      const lane = new Box3(new Vector3(-3.25, -1.4, -12.1), new Vector3(3.25, 4, -0.18));
      const launch = new Box3(new Vector3(-5, -6, -24), new Vector3(5, 6, -12.1));
      expect(obstaclesIn(exterior, deck, lane), exit.label).toEqual([]);
      expect(obstaclesIn(exterior, deck, launch), exit.label).toEqual([]);
    }
    const mount = new Group();
    const port = gate.exits[0];
    mount.position.fromArray(port.origin);
    mount.rotation.y = port.yawRad;
    mount.translateZ(-12);
    mount.updateMatrixWorld(true);
    const bed = new Box3(new Vector3(-half - 3, floor - 6, far - 3), new Vector3(half + 3, 17, 1));
    expect(obstaclesIn(exterior, mount, bed)).toEqual([]);
  });

  swingTest(decks[0].id, fixture);
});

describe.each(decks.slice(1))('$id clearance', (source) => {
  swingTest(source.id, useShip(source));
});

function swingTest(id: ShipContext['id'], fixture: ReturnType<typeof useShip>) {
  it(`keeps the swept line and passenger clear of the ${id} exterior`, () => {
    const { ctx, exterior } = fixture();
    const exit = ctx.layout.exits[0];
    const mount = new Group();
    mount.position.fromArray(exit.origin);
    mount.rotation.y = exit.yawRad;
    const { frame } = swingRig(ctx);
    mount.add(frame);
    mount.updateMatrixWorld(true);

    const box = new Box3(
      new Vector3(-bankX - 10, -plunge - 3, -5.5),
      new Vector3(bankX + 10, 76, 5.5),
    );

    expect(obstaclesIn(exterior, frame, box)).toEqual([]);
    const lift = frame.getObjectByName('Swing · deck lift')!;
    const inward = new Vector3(0, 0, 1).transformDirection(mount.matrixWorld);
    for (const x of [-1.72, 1.72]) {
      const from = mount.localToWorld(new Vector3(x, 1.56, -4));
      const back = from.clone().addScaledVector(inward, 5);
      const skin = new Raycaster(from, inward).intersectObject(exterior, true)[0]!;
      const boot = new Raycaster(back, inward.clone().negate()).intersectObject(lift, true)[0]!;
      const compress = 5 - skin.distance - boot.distance;
      expect(compress, 'sealed passenger connection').toBeGreaterThan(0.01);
      expect(compress, 'no exposed collar through the hull').toBeLessThan(0.18);
    }
    const structure = frame.getObjectByName('Swing · cantilever')!;
    const eyeLevel = new Box3(
      new Vector3(-bankX - 1.5, 1.42, -1.8),
      new Vector3(-bankX + 64, 1.9, 18),
    );
    expect(obstaclesIn(structure, frame, eyeLevel), 'boarding sight line').toEqual([]);
    for (const z of [0, 11.36]) {
      const start = frame.localToWorld(new Vector3(-bankX, -1.52, z));
      const direction = new Vector3(-1, 0, 0).transformDirection(frame.matrixWorld);
      const skin = new Raycaster(start, direction).intersectObject(exterior, true)[0];
      const depth = 40 - frame.position.z - bankX;
      const over = start.clone().addScaledVector(direction, depth);
      const joint = new Raycaster(over, direction.negate()).intersectObject(structure, true)[0];
      expect(skin).toBeDefined();
      expect(joint).toBeDefined();
      const overlap = depth - skin!.distance - joint!.distance;
      expect(overlap).toBeGreaterThan(1);
      expect(overlap).toBeLessThan(12);
    }
  });
}
