import { DisposableBag } from '@engine/core/disposable';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { afterEach, expect, it } from 'vitest';
import { braces } from '@/plugins/builtin/skypark/sky-gate-viaduct-braces';
import { gallery } from '@/plugins/builtin/skypark/sky-gate-viaduct-gallery';
import { hallStation } from '@/plugins/builtin/skypark/sky-gate-viaduct-light';
import { viaducts } from '@/plugins/builtin/skypark/sky-gate-viaducts';
import { entrance } from '@/plugins/builtin/skypark/sky-gate-terminal-vestibule';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';
import type { Coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';

const bags: DisposableBag[] = [];
afterEach(() => {
  for (const bag of bags.splice(0)) bag.dispose();
});
function surfaces(build: (w: Works) => void, frame: 'local' | 'hull' = 'local') {
  const bag = new DisposableBag();
  bags.push(bag);
  const works = new Works(frame);
  build(works);
  const material = bag.track(new MeshBasicMaterial({ side: DoubleSide }));
  const span = works.finish(
    { bag } as ShipContext,
    new Proxy({} as Coatings, { get: () => material }),
  );
  span.updateMatrixWorld();
  return span;
}

it('wraps each end of both rakers in a fitted collar while leaving the shaft clear', () => {
  const bearings = surfaces((w) => braces(w, (x, y, z) => [x, y, z], 0, 39));
  const sight = new Raycaster(new Vector3(), new Vector3(0, 0, 1), 0, 4);
  for (const side of [-1, 1]) {
    for (const y of [2.04, 19.6, 34.73]) {
      const x = side * (1.23 + ((16 - 1.23) * (y - 1.4)) / (39 - 3.5 - 1.4));
      sight.ray.origin.set(x, y, -2);
      const hits = sight.intersectObject(bearings);
      const inside = y === 19.6;
      expect(hits).toHaveLength(inside ? 2 : 4);
      expect(hits[inside ? 0 : 1]!.point.z).toBeCloseTo(-0.76, 3);
      const minimumHalfWidth = inside ? 0.759 : 0.84;
      expect(hits[0]!.point.z).toBeLessThan(-minimumHalfWidth);
      expect(hits.at(-1)!.point.z).toBeGreaterThan(minimumHalfWidth);
    }
  }
});

it('keeps the sockets open to the casting through each tilted inspection head', () => {
  const bearings = surfaces((w) => braces(w, (x, y, z) => [x, y, z], 0, 39));
  for (const [x, h, z, slope] of [
    [1.46, 1.14, -1.628, 0.5 / 0.827],
    [16, 39 - 3.362, -1.438, -0.35 / 0.772],
  ] as const) {
    const sight = new Raycaster(new Vector3(), new Vector3(0, -slope, 1).normalize(), 0, 2);
    const depth = (offset: number) => {
      sight.ray.origin.set(x + offset, h, z).addScaledVector(sight.ray.direction, -1);
      return sight.intersectObject(bearings)[0]!.distance;
    };
    expect(depth(0.007)).toBeCloseTo(1, 3);
    expect(depth(0.103)).toBeCloseTo(0.914, 3);
  }
});

it('keeps the contact falloff on one continuous board surface at the foot of each raker', () => {
  const hall = surfaces((w) => gallery(w, (u, h, d) => [u * (246 / 0.85), h, d], false));
  const wood = hall.getObjectByName('Sky Gate • teak');
  if (!(wood instanceof Mesh) || !(wood.geometry instanceof BufferGeometry))
    throw new Error('missing decking');
  const rgb: unknown = wood.geometry.getAttribute('color');
  if (!(rgb instanceof BufferAttribute)) throw new Error('missing contact colour');
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 3);
  for (const side of [-1, 1]) {
    const tint = (d: number) => {
      down.ray.origin.set(0.153, -21, side * (61.6 - d));
      const floor = down.intersectObject(wood);
      expect(floor).toHaveLength(1);
      expect(floor[0]!.point.y).toBeCloseTo(-22.83, 3);
      const face = floor[0]!.face!;
      return [face.a, face.b, face.c].map((i) => rgb.getX(i));
    };
    expect(Math.max(...tint(2.103))).toBeLessThan(Math.min(...tint(4.252)));
  }
});

it('registers the polished paving to each mirrored lift bank and batches all landings together', () => {
  const bridges = surfaces(viaducts, 'hull');
  const stone = bridges.children.filter((c) => c.name === 'Sky Gate • pavingLobby');
  expect(stone).toHaveLength(1);
  const probe = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 3);
  for (const s of [-1, 1]) {
    const level = s < 0 ? 210 : 98;
    probe.ray.origin.set(539 * s, level + 1, -2060 + 1.35);
    const street = probe.intersectObjects(stone)[0]!;
    expect(street.uv!.x * 1248).toBeCloseTo(2.5, 3);
    expect(street.uv!.y * 912).toBeCloseTo(1.35, 3);
    for (const flank of [-1, 1]) {
      probe.ray.origin.set(487.13 * s, 474.1, -1216.36 + flank * 28.8 + 1.35);
      const span = probe.intersectObjects(stone)[0]!;
      expect(span.uv!.x * 1248 - hallStation).toBeCloseTo(2.5, 3);
      expect(span.uv!.y * 912 - flank * 19.2).toBeCloseTo(1.35, 3);
    }
  }
});

it.each([-1, 1])(
  'registers the visible safety band across single-thickness leaves on side %i',
  (sign) => {
    const foyer = surfaces((w) => entrance(w, 592 * sign, -2060, 210));
    const ray = new Raycaster(new Vector3(), new Vector3(sign, 0, 0), 0, 2);
    for (const u of [-3.54, -0.567, 0.784, 3.112]) {
      ray.ray.origin.set(535.4 * sign, 211.314, -2060 + u);
      const hits = ray.intersectObject(foyer);
      expect(hits).toHaveLength(1);
      const pane = hits[0]!;
      expect(pane.object.name).toBe('Sky Gate • crystalDoors');
      expect(pane.distance).toBeCloseTo(1.1, 3);
      expect(pane.uv!.x * 1248).toBeCloseTo(u, 3);
      expect(pane.uv!.y * 912).toBeCloseTo(1.314, 3);
    }
  },
);
