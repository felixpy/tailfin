import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DisposableBag } from '@engine/core/disposable';
import { Group, Raycaster, Vector3 } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import type { Model } from '@/plugins/sdk';
import { layout } from '@/plugins/builtin/skypark/nadir-layout';
import { galleryArc, promenade, promenadePoint } from '@/plugins/builtin/skypark/promenade-layout';
import { createPromenadeRooms } from '@/plugins/builtin/skypark/promenade-rooms';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { gallery } from '@/plugins/sdk/deck/gallery';
import { restoreFinishes } from '@/plugins/sdk/deck/gallery-finishes';
import { grain } from '@/plugins/sdk/deck/grain';
import {
  fixedPanels,
  restoreContacts,
  type GalleryKind,
} from '@/plugins/sdk/deck/gallery-transfer';
import { station } from '@/plugins/sdk/deck/plan';

function fixture(): ShipContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    bag,
    id: 'nadir',
    layout,
    lighting: { sunAzimuth: 36, sunElevation: 32 },
    reduceFlashes: () => false,
    sampleElevation: () => 0,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      byName: new Map(),
      getNode: () => undefined,
    },
  };
}

function contactLight(room: Group, venue: GalleryKind, asset: string) {
  const panels = fixedPanels(room, venue).map((p) => p.geometry);
  const data = gunzipSync(readFileSync('src/plugins/sdk/deck/gallery-' + asset + '.bin'));
  const first = panels[0]!.getAttribute('color');
  expect(restoreContacts(panels, data.subarray(0, data.length - 2))).toBe(false);
  expect(first.array.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  const mismatch = new Uint8Array(data);
  mismatch[panels.length * 8] = mismatch[panels.length * 8]! ^ 255;
  expect(restoreContacts(panels, mismatch)).toBe(false);
  expect(first.array.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  expect(restoreContacts(panels, data)).toBe(true);
  for (const g of panels) {
    const color = g.getAttribute('color');
    expect(color.array.some((v, i) => i % 4 === 3 && v < 180)).toBe(true);
    expect(color.array.some((v, i) => i % 4 === 3 && v > 214)).toBe(true);
  }
  return panels.length;
}

it('installs measured panels atomically, preserving the stock weave and rubber relief', () => {
  const map = grain(fixture());
  const data = gunzipSync(readFileSync('src/plugins/sdk/deck/gallery-finishes.bin'));
  const raw = new Uint8Array(map.image.data!);
  expect(restoreFinishes(map, data.subarray(0, data.length - 1))).toBe(false);
  const version = map.version;
  expect(restoreFinishes(map, data)).toBe(true);
  expect(map.version).toBe(version + 1);
  const stride = 4 * map.image.width * map.image.height;
  for (let i = 0; i < map.image.depth; i++) {
    const begin = i * stride;
    const current = map.image.data!;
    const changed = raw.subarray(begin, begin + stride).some((x, j) => current[begin + j] !== x);
    expect(changed).toBe([1, 3, 5].includes(i));
  }
});

it.each(['corona', 'sky-gate'])(
  'keeps the %s passenger route clear below the arch and lift fixtures',
  (id) => {
    const room = new Group();
    const open = gallery({ ...fixture(), id }, room);
    open({ card: 1, lift: 1 });
    room.updateMatrixWorld(true);
    const forward = new Vector3(0, 0, 1);
    for (const y of [0.183, 0.749, 1.204, 2.051]) {
      for (const side of [-1, 1]) {
        const passage = new Raycaster(new Vector3(side * 1.396, y, 4.215), forward, 0, 4.92);
        const lift = new Raycaster(
          new Vector3(station.liftX + side * 0.957, y, 9.102),
          forward,
          0,
          7.302,
        );
        expect(passage.intersectObject(room)).toHaveLength(0);
        expect(lift.intersectObject(room)).toHaveLength(0);
      }
      const cross = new Raycaster(
        new Vector3(-0.12, y, 8.97),
        new Vector3(1, 0, 0),
        0,
        station.liftX + 0.375,
      );
      expect(cross.intersectObject(room)).toHaveLength(0);
    }
  },
);

it.each(['nadir', 'corona', 'sky-gate', 'selene'])(
  'keeps %s transfer doors clear of fixed geometry and static lighting',
  (id) => {
    const room = new Group();
    const open = gallery({ ...fixture(), id }, room);
    const hall = room.children[0] as Group;
    expect(contactLight(hall, 'concourse', id === 'selene' ? 'orbit' : 'light')).toBe(1);
    for (const fraction of [0, 1]) {
      open({ card: fraction, lift: fraction });
      room.updateMatrixWorld(true);
      for (const [x, z] of [
        [0, station.hatch],
        [station.liftX, station.gallery],
      ] as const) {
        for (const dx of [-0.396, 0.203])
          for (const h of [0.261, 1.57, 2.04]) {
            const ray = new Raycaster(
              new Vector3(x + dx, h, z - 0.63),
              new Vector3(0, 0, 1),
              0,
              2.18,
            );
            expect(ray.intersectObject(room).length > 0).toBe(fraction === 0);
          }
      }
    }
  },
);

it('keeps printed photos and transparent contact cards outside promenade lighting', () => {
  expect(contactLight(createPromenadeRooms(fixture()), 'promenade', 'promenade')).toBe(5);
});

it('keeps the two service grids open over their pans and the supported cup below both outlets', () => {
  const room = createPromenadeRooms(fixture());
  const machine = room.getObjectByName('Nadir · water service')!;
  const down = new Vector3(0, -1, 0);
  const top = (x: number, y: number, z: number, axis = down) => {
    const origin = promenadePoint(
      promenade.inside + z,
      promenade.floor + y,
      (galleryArc.pantry * Math.PI) / 180 - x / promenade.inside,
    );
    const hit = new Raycaster(origin, axis).intersectObject(machine)[0]!;
    return hit.point.y - promenade.floor;
  };
  for (const [x, h] of [
    [-0.59, 0.999],
    [0.59, 1.226],
  ] as const) {
    expect(top(x + 0.116, h + 0.023, 0.509)).toBeCloseTo(h - 0.009, 4);
    expect(top(x + 0.102, h + 0.023, 0.509)).toBeCloseTo(h, 4);
  }
  for (const x of [0.59 - 0.022, 0.59 + 0.022]) {
    const drip = top(x, 1.361, 0.551, new Vector3(0, 1, 0));
    expect(drip).toBeCloseTo(1.371, 4);
    expect(top(x, 1.365, 0.551)).toBeCloseTo(1.302, 3);
  }
});
