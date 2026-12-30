import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { onTestFinished, expect, it } from 'vitest';
import type { Model, VehicleContext } from '@/plugins/sdk';
import { createBoardLift } from '@/plugins/sdk/pool/board-lift';
import { orbitalKey } from '@/plugins/sdk/pool/irradiance-sources';
import { posts } from '@/plugins/sdk/pool/orbit-port-light';
import { orbitPorts } from '@/plugins/sdk/pool/orbit-ports';
import { jambs, pane } from '@/plugins/sdk/pool/orbit-ports-trim';
import { chessboard } from '@/plugins/sdk/pool/orbit-terrace-chess';
import { Shell } from '@/plugins/sdk/pool/shell-parts';
import { level } from '@/plugins/sdk/pool/tower-parts';

function room(): VehicleContext {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  return {
    id: 'selene',
    bag,
    lighting: { sunElevation: 36, sunAzimuth: 123 },
    sampleElevation: () => 0,
    reduceFlashes: () => false,
    model: {
      scene: new T.Group(),
      animations: [],
      byName: new Map(),
      getNode: () => undefined,
      gltf: {} as Model['gltf'],
    },
  };
}

function cast(root: T.Object3D, from: T.Vector3Tuple, axis: T.Vector3Tuple, range: number) {
  return new T.Raycaster(new T.Vector3(...from), new T.Vector3(...axis), 0, range).intersectObject(
    root,
  );
}

it('protects both wet approaches even with the lift overhead and clears the moving shell', () => {
  const lift = createBoardLift(room());
  for (const y of [level, 2.6, 0]) {
    lift.pose(y, 1);
    lift.root.updateMatrixWorld(true);
    for (const s of [-1, 1]) {
      const panels = cast(lift.root, [1.61 * s, 1.548, 8.217], [-s, 0, 0], 0.6);
      const surfaces = panels.map((hit) => Math.round(hit.point.x * s * 1000));
      expect(surfaces).toEqual(y ? [1328] : [1328, 1166]);
    }
  }
});

it('keeps each angled port clear from the pool edge to the launch platform', () => {
  const b = new Shell();
  orbitPorts(b);
  const bulkhead = b.assemble(room());
  for (const y of [0.34, 1.33, 2.72, 7.4, level + 1.501]) {
    for (let i = 1; i < jambs.length; i++) {
      const a = jambs[i - 1]!;
      const c = jambs[i]!;
      for (const x of [a.x(y) + a.half + 0.018, (a.x(y) + c.x(y)) / 2, c.x(y) - c.half - 0.018]) {
        const hits = cast(bulkhead, [x, y, -9.2], [0, 0, -1], 1);
        expect(hits).toHaveLength(1);
        expect(hits[0]!.point.z).toBeCloseTo(-9.82, 4);
      }
    }
  }
});

it('projects the solar shadow onto the actual limits of both inclined rebates', () => {
  const b = new Shell();
  orbitPorts(b);
  const bulkhead = b.assemble(room());
  const ray = new T.Vector3(...orbitalKey).normalize();
  for (const post of posts.slice(1, -1)) {
    for (const y of [1.8, 4.45, 8.8, 11.2]) {
      for (const side of [-1, 1]) {
        const x = (side > 0 ? post.right : post.left) + y * post.slope;
        for (const delta of [-0.002, 0.002]) {
          const start = new T.Vector3(x + delta * side, y, pane).addScaledVector(ray, -0.825);
          const hits = cast(bulkhead, start.toArray(), ray.toArray(), 1.32);
          const blocked = hits.some((hit) => Math.abs(hit.point.z - pane) > 0.0002);
          expect(blocked).toBe(delta < 0);
        }
      }
    }
  }
});

it('seats the four ranks and developed pieces on their proper squares in the opening', () => {
  const b = new Shell();
  chessboard(b);
  const board = b.assemble(room());
  const ranks = [
    'X.XXXXXX',
    '.XXX.XXX',
    'X.X.....',
    '.X..X...',
    '....X...',
    '.....X..',
    'XXXX.XXX',
    'XXXXX..X',
  ];
  const silhouettes = ranks.map((_, j) =>
    Array.from({ length: 8 }, (_square, i) => {
      const x = (i - 3.5) * 0.087 + 0.0007;
      const z = (j - 3.5) * 0.087 + 0.0002;
      const top = cast(board, [x, 0.14, z], [0, -1, 0], 0.16)[0]!.point.y;
      expect(top).toBeGreaterThan(0.021);
      return top > 0.045 ? 'X' : '.';
    }).join(''),
  );
  expect(silhouettes).toEqual(ranks);
});
