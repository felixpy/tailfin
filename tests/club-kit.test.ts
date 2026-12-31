import { DisposableBag } from '@engine/core/disposable';
import {
  Box3,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Triangle,
  Vector3,
} from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { benchTop, chartTable, loungeOffset, plinth } from '@/plugins/sdk/pool/gallery-plan';
import { addClubKit } from '@/plugins/sdk/pool/club-kit';
import { rail } from '@/plugins/sdk/pool/club-kit-rack';
import { printChart } from '@/plugins/sdk/pool/club-kit-chart';

function setup(shaft: boolean, id = 'nadir') {
  const bag = new DisposableBag();
  const ctx: VehicleContext = {
    id,
    bag,
    lighting: { sunElevation: 25, sunAzimuth: 230 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new Group(),
      animations: [],
      gltf: {} as Model['gltf'],
      getNode: () => undefined,
      byName: new Map(),
    },
  };
  const room = new Group();
  addClubKit(ctx, room, shaft);
  return { bag, room };
}

function requiredMesh(room: Group, name: string): Mesh {
  const m = room.children.find((node): node is Mesh => node instanceof Mesh && node.name === name);
  if (!m) throw Error('Missing ' + name);
  return m;
}

const settings = [
  ['left slide', 5.7 + loungeOffset, benchTop.x, 0, 0.25, plinth, 0.07],
  ['right slide', 5.7 + loungeOffset, benchTop.x, -0.25, 0, plinth, 0.07],
  ['goggles', benchTop.x, 6.92 + loungeOffset, -0.66, -0.46, benchTop.y, 0.03],
  ['flask', benchTop.x, 6.92 + loungeOffset, -0.86, -0.66, benchTop.y, 0.21],
  ['band', benchTop.x, 6.92 + loungeOffset, -0.46, -0.24, benchTop.y, 0.018],
  ['chart', -6.7, -6.12, 6, 6.65, chartTable.y, 0.025],
  ['mug', -6.7, -6.45, 6.65, 7.2, chartTable.y, 0.09],
  ['glasses', -6.45, -6.12, 6.65, 7.2, chartTable.y, 0.04],
  ['rack', -4.75, -2.86, 9.83, 9.981, 9.9805, 0.55],
] as const;

it.each([true, false])('grounds the pool belongings on their own supports (shaft %s)', (shaft) => {
  const { room, bag } = setup(shaft);
  try {
    expect(room.children).toHaveLength(2);
    const mesh = requiredMesh(room, 'Pool · club equipment');
    const visible = shaft ? settings.slice(0, 5) : settings;
    const bounds = visible.map(() => new Box3());
    const p = mesh.geometry.getAttribute('position'),
      n = mesh.geometry.getAttribute('normal'),
      uv = mesh.geometry.getAttribute('uv');
    const v = new Vector3(),
      normal = new Vector3();
    let ink = 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const j = visible.findIndex(([, a, b, c, d]) => v.x >= a && v.x < b && v.z >= c && v.z < d);
      if (j < 0) throw Error('Unseated equipment at ' + v.toArray().join(', '));
      bounds[j]!.expandByPoint(v);
      if (!(Math.abs(normal.fromBufferAttribute(n, i).lengthSq() - 1) < 0.001))
        throw Error('Missing normal');
      if (uv.getX(i) >= 0) {
        if (visible[j]![0] !== 'chart') throw Error('Print escaped the pages');
        ink++;
      }
    }
    expect(ink > 0).toBe(!shaft);
    for (const [i, [name, , , , , contact, height]] of visible.entries()) {
      const zone = bounds[i]!;
      expect(name === 'rack' ? zone.max.z : zone.min.y, name).toBeCloseTo(contact, 5);
      expect(zone.max.y - zone.min.y, name).toBeGreaterThan(height);
    }
    const tri = new Triangle(),
      index = mesh.geometry.getIndex()!;
    expect(index.count / 3).toBeLessThan(20000);
    for (let i = 0; i < index.count; i += 3) {
      tri.a.fromBufferAttribute(p, index.getX(i));
      tri.b.fromBufferAttribute(p, index.getX(i + 1));
      tri.c.fromBufferAttribute(p, index.getX(i + 2));
      if (!(tri.getArea() > 1e-13)) throw Error('Collapsed face at ' + i);
    }
  } finally {
    bag.dispose();
  }
  expect(room.children).toHaveLength(0);
});

it('does not project a contact shadow across any timber joint', () => {
  const { room, bag } = setup(false);
  try {
    const mesh = requiredMesh(room, 'Pool · kit contacts');
    expect(mesh.castShadow).toBe(false);
    const g = mesh.geometry,
      p = g.getAttribute('position'),
      index = g.getIndex()!;
    const contacts = new Set<string>();
    const wall = new Box3(),
      point = new Vector3();
    for (let i = 0; i < index.count; i += 3) {
      const v = index.getX(i);
      if (p.getZ(v) > 9.8) {
        contacts.add('wall');
        for (let j = 0; j < 3; j++) {
          wall.expandByPoint(point.fromBufferAttribute(p, index.getX(i + j)));
        }
        continue;
      }
      const x0 = p.getX(v);
      const bench = x0 >= benchTop.x;
      const table = x0 < 0;
      const edge = benchTop.x + Math.floor((x0 - benchTop.x) / benchTop.pitch) * benchTop.pitch;
      const surface = bench ? benchTop.y : table ? chartTable.y : plinth;
      expect(p.getY(v)).toBeCloseTo(surface + 0.0006, 5);
      contacts.add(bench ? 'bench' : table ? 'table' : 'deck');
      for (let j = 0; j < 3; j++) {
        const k = index.getX(i + j);
        const x = p.getX(k);
        if (bench && (x < edge || x > edge + benchTop.width))
          throw Error('Shadow crosses a slat joint');
        if (
          table &&
          (Math.abs(x - chartTable.x) > chartTable.width / 2 ||
            Math.abs(p.getZ(k) - chartTable.z) > chartTable.depth / 2)
        )
          throw Error('Shadow extends past the table');
        if (!bench && !table && x > benchTop.x) throw Error('Sandal shadow crosses the bench');
      }
    }
    expect(contacts).toEqual(new Set(['deck', 'bench', 'table', 'wall']));
    expect(wall.min.z).toBeCloseTo(rail.z - 0.0006, 5);
    expect(wall.max.z).toBeCloseTo(wall.min.z, 5);
    expect(wall.min.x).toBeGreaterThan(-4.78);
    expect(wall.max.x).toBeLessThan(-2.745);
  } finally {
    bag.dispose();
  }
});

it('seats both grips and both heel straps on their pegs, leaving the second board out on loan', () => {
  const { room, bag } = setup(false);
  const probe = new Mesh(
    requiredMesh(room, 'Pool · club equipment').geometry,
    new MeshBasicMaterial({ side: DoubleSide }),
  );
  const ray = new Raycaster();
  const depth = (x: number, y: number) => {
    ray.ray.origin.set(rail.x + x, rail.y + y, rail.z - 0.25);
    ray.ray.direction.set(0, 0, 1);
    const [hit] = ray.intersectObject(probe, false);
    return hit ? rail.z - hit.point.z : 0;
  };
  try {
    for (const x of [0.372, 0.526, -0.013, 0.141, -0.252, -0.479]) {
      expect(depth(x, 0.002)).toBeCloseTo(0.112, 4);
      expect(depth(x, -0.081)).toBe(0);
    }
    expect(depth(0.064, -0.2)).toBe(0);
    expect(depth(0.449, -0.2)).toBeCloseTo(0.074, 4);
    for (const x of [0.372, 0.526, -0.252, -0.479]) {
      ray.ray.origin.set(rail.x + x + 0.00001, rail.y - 0.05, rail.z - (x < 0 ? 0.079 : 0.057));
      ray.ray.direction.set(0, 1, 0);
      const touching = ray
        .intersectObject(probe, false)
        .filter((hit) => Math.abs(hit.point.y - rail.y - 0.013) < 0.00005);
      expect(new Set(touching.map((hit) => Math.sign(hit.face!.normal.y)))).toEqual(
        new Set([-1, 1]),
      );
    }
  } finally {
    probe.material.dispose();
    bag.dispose();
  }
});

it('leaves the orbital diving hall untouched', () => {
  const { room, bag } = setup(false, 'selene');
  try {
    expect(room.children).toHaveLength(0);
  } finally {
    bag.dispose();
  }
});

it.each([false, true])(
  'releases the flight photo even if room eviction interrupts decoding (%s)',
  async (evict) => {
    const bag = new DisposableBag();
    const close = vi.fn<() => void>();
    const drawImage = vi.fn<(bitmap: ImageBitmap, x: number, y: number) => void>();
    const paper = new Proxy(
      { drawImage },
      { get: (target, key) => (key === 'drawImage' ? target.drawImage : () => undefined) },
    );
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return paper;
        }
      },
    );
    vi.stubGlobal('Path2D', String);
    vi.stubGlobal('fetch', async () => new Response(new Blob(['photo'])));
    vi.stubGlobal('createImageBitmap', async () => {
      if (evict) bag.dispose();
      return { close };
    });
    try {
      const print = printChart({ bag });
      expect(print).toBeDefined();
      const before = print!.version;
      await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
      expect(drawImage).toHaveBeenCalledTimes(evict ? 0 : 1);
      expect(print!.version).toBe(before + (evict ? 0 : 1));
    } finally {
      bag.dispose();
      vi.unstubAllGlobals();
    }
  },
);
