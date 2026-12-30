import { DisposableBag } from '@engine/core/disposable';
import {
  BufferGeometry,
  CustomBlending,
  DataTexture,
  Group,
  InstancedMesh,
  LOD,
  Matrix4,
  Mesh,
  MeshLambertNodeMaterial,
  type Object3D,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  Raycaster,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
} from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Model } from '@/plugins/sdk';
import type { ShipContext } from '@/plugins/builtin/skypark/spec';
import { hullOccluder } from '@/plugins/builtin/skypark/hull-exposure';
import {
  arcadeDetails,
  arcades,
  arcadeSection,
  coveredMarkets,
  parcels,
  pierCount,
} from '@/plugins/builtin/skypark/sky-gate-districts';
import { coatings } from '@/plugins/builtin/skypark/sky-gate-finish';
import { station } from '@/plugins/builtin/skypark/sky-gate-halls';
import { layout } from '@/plugins/builtin/skypark/sky-gate-layout';
import {
  house,
  channel,
  vaultedHall,
  waterline,
} from '@/plugins/builtin/skypark/sky-gate-orangerie';
import { seatBays, seatingAreas, squares } from '@/plugins/builtin/skypark/sky-gate-quays';
import { hullReflection } from '@/plugins/builtin/skypark/sky-gate-reflection';
import { spanX } from '@/plugins/builtin/skypark/sky-gate-span';
import {
  aftCourt,
  avenues,
  centralWalk,
  crossRoad,
  foreCourt,
  ground,
} from '@/plugins/builtin/skypark/sky-gate-walks';
import { Works } from '@/plugins/builtin/skypark/sky-gate-works';

describe('Sky Gate civic quarter', () => {
  const stations = parcels.filter((p) => p.use === 'station');
  const gardens = parcels.filter((p) => p.use === 'hall');
  let halls: Group;
  let market: Group;
  let canopies: Group;
  let details: Group;
  const frames: Mesh[] = [];
  const clumps: Vector3[] = [];
  const boughs: InstancedMesh<BufferGeometry>[] = [];
  let walks: Group;
  let paint: ReturnType<typeof coatings>;
  beforeAll(() => {
    const bag = new DisposableBag();
    const ctx: ShipContext = {
      id: 'sky-gate',
      layout,
      bag,
      lighting: { sunElevation: 22, sunAzimuth: 44 },
      model: {
        scene: new Group(),
        byName: new Map(),
        getNode: () => undefined,
        animations: [],
        get gltf(): Model['gltf'] {
          throw new Error('No glTF asset in the civic quarter fixture');
        },
      },
      sampleElevation: () => 0,
      reduceFlashes: () => true,
    };
    paint = coatings(ctx, hullReflection(ctx));
    const glass = new Works('hull');
    for (const [i, p] of gardens.entries()) vaultedHall(glass, p, p.lobes, i);
    halls = glass.finish(ctx, paint);
    const buildings = new Works('hull');
    for (const p of stations) station(buildings, p);
    market = buildings.finish(ctx, paint);
    const aisles = new Works('hull');
    coveredMarkets(aisles);
    canopies = aisles.finish(ctx, paint);
    details = arcadeDetails(ctx, paint);
    details.updateMatrixWorld(true);
    const detail = (n: Object3D): n is InstancedMesh<BufferGeometry> =>
      n instanceof InstancedMesh && n.geometry instanceof BufferGeometry;
    details.traverse((node) => {
      if (!detail(node)) return;
      if (node.name.endsWith('boughs')) boughs.push(node);
      const model = new Matrix4();
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, model);
        model.premultiply(node.matrixWorld);
        if (node.name.endsWith('arcade frame')) {
          const sample = new Mesh(node.geometry, paint.copper);
          sample.matrixWorld.copy(model);
          frames.push(sample);
        } else if (node.name.endsWith('understorey') && i === 0) {
          const pos = node.geometry.getAttribute('position');
          clumps.push(new Vector3().fromBufferAttribute(pos, 1).applyMatrix4(model));
        }
      }
    });
    const streets = new Works('hull');
    avenues(streets);
    squares(streets);
    walks = streets.finish(ctx, paint);
    return () => bag.dispose();
  });

  it('grows the leader and all limbs out of a single shared bark surface', () => {
    expect(new Set(boughs.map((m) => m.geometry)).size).toBe(1);
    expect(boughs.some(hullOccluder)).toBe(false);
    const g = boughs[0]!.geometry;
    const indices = g.getIndex()!;
    const pos = g.getAttribute('position');
    const neighbours = new Map<number, Set<number>>();
    for (let i = 0; i < indices.count; i++) {
      const a = indices.getX(i);
      const b = indices.getX(i % 3 === 2 ? i - 2 : i + 1);
      if (!neighbours.has(a)) neighbours.set(a, new Set());
      neighbours.get(a)!.add(b);
    }
    const connected = new Set([indices.getX(0)]);
    for (const i of connected) for (const j of neighbours.get(i)!) connected.add(j);
    expect(connected.size).toBe(neighbours.size);
    const crown = Array.from(connected).filter((i) => pos.getY(i) > 4);
    expect(crown.some((i) => Math.hypot(pos.getX(i), pos.getZ(i)) < 0.16)).toBe(true);
    expect(crown.some((i) => Math.hypot(pos.getX(i), pos.getZ(i)) > 1)).toBe(true);
    const grafts = halls.children.find(
      (n): n is Mesh<BufferGeometry> =>
        n.name.endsWith('foliage') && n instanceof Mesh && n.geometry instanceof BufferGeometry,
    );
    if (!grafts) throw new Error('Missing crown sprays');
    const uv = grafts.geometry.getAttribute('uv');
    let sprays = 0;
    for (let i = 0; i < uv.count; i++) if (uv.getX(i) === 4.5 && uv.getY(i) === 0) sprays++;
    expect(sprays).toBe(7 * boughs.reduce((n, m) => n + m.count, 0));
  });

  it('shares a frame across all portals and culls the near detail per camera', () => {
    const total = arcades.reduce((n, [, , run]) => n + 2 * (pierCount(run) + 1), 0);
    expect(frames).toHaveLength(total);
    expect(new Set(frames.map((m) => m.geometry)).size).toBe(1);
    const camera = new PerspectiveCamera(50, 1, 0.2, 360000);
    const visible = (x: number, y: number, z: number) => {
      camera.position.set(x, y, z);
      camera.updateMatrixWorld(true);
      let count = 0;
      details.traverse((node) => {
        if (node instanceof LOD) node.update(camera);
        if (node instanceof InstancedMesh && node.visible) count += node.count;
      });
      return count;
    };
    expect(visible(55, -175.6, -1135)).toBeGreaterThan(0);
    expect(visible(-10378, 6908, -15739)).toBe(0);
    expect(visible(-525, 211, -1141)).toBeGreaterThan(0);
    expect(visible(54, 70, -1580)).toBe(0);
  });

  it('attenuates sky coverage through every pane without occluding the deeper scene', () => {
    for (const pane of [paint.pavilion, paint.canopy, paint.crystal]) {
      expect(pane).toMatchObject({
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
      });
    }
  });

  it('terminates glass within the gasket and bears both sides of every market roof on the light rail', () => {
    const glass = canopies.children.filter((m) => m.name.endsWith('pavilion'));
    const frame = canopies.children.filter((m) => m.name.endsWith('alloy'));
    for (const [x, z, run] of arcades) {
      const bays = pierCount(run);
      for (const flank of [-1, 1])
        for (const side of [-1, 1]) {
          const centre = spanX(flank * x + side * 8);
          const vertical = (offset: number, along: number) =>
            new Raycaster(
              new Vector3(centre + offset * side, ground + 4.7, z + along),
              new Vector3(0, 1, 0),
              0,
              0.6,
            );
          const mid = -run + run / bays;
          expect(vertical(0.002, mid).intersectObjects(glass, false)).toHaveLength(0);
          const edge = vertical(-0.002, mid).intersectObjects(glass, false)[0];
          expect(edge?.point.y).toBeCloseTo(ground + 5.11, 2);
          const cut = vertical(-0.002, mid).intersectObjects(frame, false);
          const levels = cut.map((h) => Math.round((h.point.y - ground) * 1000));
          expect(levels).toEqual([4805, 5075, 5075, 5135, 5135, 5187]);
          for (const i of [0, Math.floor(bays / 2), bays]) {
            const section = vertical(-0.102, -run + (i * 2 * run) / bays + 0.031);
            const joint = section
              .intersectObjects(frame, false)
              .filter((h) => Math.abs(h.point.y - (ground + 5.075)) < 0.0001);
            expect(joint).toHaveLength(2);
            expect(joint.map((h) => h.face?.normal.y)).toEqual(expect.arrayContaining([1, -1]));
          }
        }
    }
  });

  it('runs each tie through both visible pin faces and seats the lamp behind the capital', () => {
    const [x, z, run] = arcades[0];
    const pitch = (2 * run) / pierCount(run);
    const row = z - run + pitch * 14;
    const light = canopies.children.filter((m) => m.name.endsWith('light'));
    for (const side of [-1, 1]) {
      const col = spanX(x) + side * arcadeSection.halfSpan;
      const base = new Vector3(col - side * 0.249, ground + 3.635, row);
      const top = new Vector3(
        spanX(x) + side * arcadeSection.halfSpan * 0.5,
        ground + arcadeSection.crown - 0.25 * arcadeSection.rise - 0.365,
        row,
      );
      for (const s of [-1, 1]) {
        const towards = new Vector3(0, 0, -s);
        for (const [at, width] of [
          [base, 0.124],
          [top, 0.124],
          [base.clone().lerp(top, 0.5), 0.066],
        ] as const) {
          const eye = at.clone().add(new Vector3(0.009, 0.004, s * 0.4));
          const cheek = new Raycaster(eye, towards, 0, 0.4).intersectObjects(frames, false)[0];
          expect(cheek?.point.z).toBeCloseTo(row + s * width, 3);
        }
      }
      const fromBelow = (offset: number) =>
        new Raycaster(
          new Vector3(col + 0.024, ground + 4.66, row + offset),
          new Vector3(0, 1, 0),
          0,
          0.23,
        ).intersectObjects(light, false);
      expect(fromBelow(0.24)).toHaveLength(0);
      expect(fromBelow(1)[0]?.point.y).toBeCloseTo(ground + 4.792, 3);
      expect(fromBelow(pitch / 2)).toHaveLength(0);
    }
  });

  it('bears on both sides of the paving edge and keeps the teak outside the sole plates', () => {
    const [x, z, run] = arcades[0];
    const timber = canopies.children.filter((m) => m.name.endsWith('teak'));
    const paving = canopies.children.filter((m) => m.name.endsWith('paving'));
    const bracket = [...frames, ...canopies.children.filter((m) => m.name.endsWith('trim'))];
    for (const side of [-1, 1]) {
      const centre = spanX(x) + side * arcadeSection.halfSpan;
      const down = new Vector3(0, -1, 0);
      const ray = (d: number, along = 0.012) =>
        new Raycaster(new Vector3(centre + d * side, ground + 0.4, z - run + along), down, 0, 0.46);
      for (const edge of [-0.2, 0.2]) {
        const hits = ray(edge).intersectObjects(bracket, false);
        expect(hits[0]?.point.y).toBeCloseTo(ground + 0.084, 3);
        expect(hits.at(-1)?.point.y).toBeLessThanOrEqual(ground);
        expect(ray(edge).intersectObjects(timber, false)).toHaveLength(0);
        expect(ray(edge, -0.2).intersectObjects(paving, false)[0]?.point.y).toBeCloseTo(
          ground + 0.046,
          3,
        );
      }
      for (const ramp of [ray(0.57), ray(0, -0.57)])
        expect(ramp.intersectObjects(paving, false)[0]?.point.y).toBeCloseTo(ground + 0.023, 3);
      expect(ray(-0.26).intersectObjects(timber, false)[0]?.point.y).toBeCloseTo(ground + 0.065, 3);
    }
  });

  it('holds a low stone cap above the soil on both sides of every water garden', () => {
    const front = halls.children.filter((m) => m.name.endsWith('paving'));
    const cap = halls.children.filter((m) => m.name.endsWith('ceramic'));
    for (const p of gardens) {
      const { banks, bank } = house(p, p.lobes);
      for (const { edge, bankHeight, k } of banks) {
        const a = bank[1]!,
          b = bank[2]!;
        const crest = (v: number) => new Vector3(...edge(v, bankHeight(v), 0.39));
        const at = crest(a).lerp(crest(b), 0.44);
        const down = new Vector3(0, -1, 0);
        const above = (dx: number) =>
          new Raycaster(at.clone().add(new Vector3(k * dx, 0.2, 0)), down, 0, 0.35);
        const coping = above(0.08).intersectObjects(cap, false)[0];
        const soil = above(0.24).intersectObjects(front, false)[0];
        expect(soil?.point.y).toBeCloseTo(at.y, 3);
        expect(coping?.point.y).toBeCloseTo(at.y + 0.085, 3);
        expect(at.y - p.y).toBeLessThan(1.2);
        const stone = new Raycaster(
          at.clone().add(new Vector3(-k * 0.28, -0.29, 0)),
          new Vector3(k, 0, 0),
          0,
          0.34,
        ).intersectObjects(front, false)[0];
        expect(stone?.distance).toBeCloseTo(0.28, 3);
        expect(stone?.uv?.y).toBeLessThan(-9);
        for (const end of [bank[0]!, bank.at(-1)!]) {
          const dir = end === bank[0] ? 1 : -1;
          const eye = crest(end).add(new Vector3(k * 0.091, 0.051, -dir * 0.2));
          const cut = new Raycaster(eye, new Vector3(0, 0, dir), 0, 0.24).intersectObjects(
            cap,
            false,
          )[0];
          expect(cut?.distance).toBeCloseTo(0.177, 3);
          const along = crest(end).add(new Vector3(k * 1.1, 0, 0));
          const endFace = new Raycaster(
            along.clone().add(new Vector3(0, -0.24, -dir * 0.2)),
            new Vector3(0, 0, dir),
            0,
            0.24,
          ).intersectObjects(front, false)[0];
          expect(endFace?.distance).toBeCloseTo(0.2, 3);
          for (const inset of [0.02, 0.15]) {
            const over = along.clone().add(new Vector3(0, 0.24, dir * inset));
            const face = new Raycaster(over, down, 0, 0.26).intersectObjects(cap, false)[0];
            expect(face?.point.y).toBeCloseTo(along.y + 0.085, 3);
          }
        }
      }
    }
  });

  it('supports both ends of a human-height seat at each terrace', () => {
    const shoes = walks.children.filter((n) => n.name.endsWith('alloy'));
    const boards = walks.children.filter((n) => n.name.endsWith('teak'));
    const down = new Vector3(0, -1, 0);
    for (const [x, y, z, length, gap] of seatingAreas) {
      const bay = z - length + length / seatBays(length);
      for (const side of [-1, 1]) {
        const seat = new Vector3(spanX(x + side * gap), y + 0.7, bay - 5);
        const top = new Raycaster(seat, down, 0, 0.36).intersectObjects(boards, false)[0];
        expect(top?.point.y).toBeCloseTo(y + 0.475, 3);
        for (const leg of [-1.01, 1.01]) {
          const from = new Vector3(seat.x, y + 0.45, seat.z + leg);
          const brace = new Raycaster(from, down, 0, 0.11).intersectObjects(shoes, false)[0];
          expect(brace?.point.y).toBeCloseTo(y + 0.396, 3);
          from.x -= side * 0.21;
          const pad = new Raycaster(from, down, 0, 0.46).intersectObjects(shoes, false)[0];
          expect(pad?.point.y).toBeCloseTo(y + 0.071, 3);
        }
      }
    }
  });

  it('sets every sampled street light plumb on its foot, independent of the submerged landing', () => {
    const alloy = walks.children.filter((m) => m.name.endsWith('alloy'));
    const light = walks.children.filter((m) => m.name.endsWith('light'));
    const path = walks.children.filter((m) => m.name.endsWith('paving'));
    const down = new Vector3(0, -1, 0);
    for (const side of [-1, 1]) {
      for (const [x, y, z] of [
        centralWalk(66 / 194, 0, side * 192),
        crossRoad(foreCourt, side)(6 / 55, 0, 111),
        crossRoad(aftCourt, side)(42 / 55, 0, -111),
      ]) {
        const at = (dx: number, h: number) => new Vector3(spanX(x) + dx, y + h, z);
        const floor = new Raycaster(at(0.38, 0.3), down, 0, 0.36).intersectObjects(path, false)[0];
        expect(floor?.point.y).toBeCloseTo(y, 3);
        const pad = new Raycaster(at(0.27, 0.3), down, 0, 0.22).intersectObjects(alloy, false)[0];
        expect(pad?.point.y).toBeCloseTo(y + 0.18, 3);
        for (const [height, radius, parts] of [
          [0.38, 0.105, alloy],
          [7.4, 0.105, alloy],
          [8.2, 0.18, light],
        ] as const) {
          const probe = new Raycaster(at(0.5, height), new Vector3(-1, 0, 0), 0, 0.6);
          const stem = probe.intersectObjects(parts, false)[0];
          expect(stem?.distance).toBeCloseTo(0.5 - radius, 3);
        }
      }
    }
  });

  it('anchors every grove through the rendered slope of its bed, in a single shadow-casting batch', () => {
    const batches = halls.children.filter(
      (n): n is Mesh<BufferGeometry> =>
        n.name.endsWith('foliage') && n instanceof Mesh && n.geometry instanceof BufferGeometry,
    );
    expect(batches).toHaveLength(1);
    const trees = batches[0];
    if (!trees) throw new Error('No grove mesh');
    expect(trees.castShadow).toBe(true);
    const g = trees.geometry;
    const v = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const down = new Vector3(0, -1, 0);
    const soil = halls.children.filter((n) => n.name.endsWith('paving'));
    const roots = new Set<string>();
    const detached: string[] = [];
    for (let i = 0; i < v.count - 1; i++) {
      if (uv.getX(i) !== 0.5 || uv.getY(i) !== 0) continue;
      const root = new Vector3().fromBufferAttribute(v, i);
      const key = root
        .toArray()
        .map((n) => n.toFixed(2))
        .join('/');
      if (roots.has(key)) continue;
      roots.add(key);
      root.y += 0.25;
      const hit = new Raycaster(root, down, 0.16, 0.26).intersectObjects(soil, false);
      if (!hit.length) detached.push(key);
    }
    expect(roots.size).toBeGreaterThan(gardens.length);
    const beds = [...soil, ...walks.children.filter((n) => n.name.endsWith('paving'))];
    expect(clumps.length).toBeGreaterThan(25);
    for (const root of clumps) {
      const ray = new Raycaster(root.clone().add(new Vector3(0, 0.25, 0)), down, 0.16, 0.26);
      if (!ray.intersectObjects(beds, false).length) detached.push(root.toArray().join('/'));
    }
    expect(detached).toEqual([]);
  });

  it('keeps branches inside the alpha cutout, including the mip-filtered edge', () => {
    const trees = halls.children.find((n) => n.name.endsWith('foliage'));
    if (!(trees instanceof Mesh) || !(trees.material instanceof MeshLambertNodeMaterial)) {
      throw new Error('Missing garden canopy');
    }
    const { map, alphaTest } = trees.material;
    expect(alphaTest).toBeGreaterThan(0);
    if (!(map instanceof DataTexture) || !(map.image.data instanceof Uint8Array)) {
      throw new Error('Missing foliage atlas');
    }
    const { width, height } = map.image;
    const mask = map.image.data;
    const alpha = (x: number, y: number) => mask[(y * width + x) * 4 + 3]!;
    let border = 0;
    for (let i = 0; i < 8; i++) {
      for (let x = 0; x < width; x++) border += alpha(x, height - 1 - i);
      for (let y = 0; y < height; y++) border += alpha(i, y) + alpha(width - 1 - i, y);
    }
    expect(border).toBe(0);
    expect(alpha(Math.floor(width / 2), 0)).toBeGreaterThan(255 * alphaTest);
  });

  it('closes the waterline on all four sides and resolves the right reflected grove', () => {
    const stone = halls.children.filter((n) => n.name.endsWith('ashlar'));
    const water = halls.children.filter((n) => n.name.endsWith('basin'));
    for (const [i, p] of gardens.entries()) {
      const { banks, bank } = house(p, p.lobes);
      const mid = Math.floor(bank.length / 2);
      for (const { edge, k } of banks) {
        for (const [v, d, axis] of [
          [bank[0]!, 0, 'z'],
          [bank[mid]!, channel, 'x'],
          [bank.at(-1)!, 0, 'z'],
        ] as const) {
          const at = new Vector3(...edge(v, waterline, d));
          if (axis === 'x') at.lerp(new Vector3(...edge(bank[mid - 1]!, waterline, d)), 0.5);
          const towards = axis === 'x' ? new Vector3(k, 0, 0) : new Vector3(0, 0, v < 0.5 ? -1 : 1);
          const eye = at.clone().addScaledVector(towards, -0.13);
          eye.y += 0.045;
          const wall = new Raycaster(eye, towards, 0, 0.21).intersectObjects(stone, false)[0];
          expect(wall?.distance, p.z + '/' + axis).toBeCloseTo(0.13, 1);
          const surface = new Raycaster(eye, new Vector3(0, -1, 0), 0, 0.1).intersectObjects(
            water,
            false,
          )[0];
          expect(surface?.point.y).toBeCloseTo(at.y, 3);
          expect(Math.floor(-(surface?.uv?.x ?? 0)) - 2).toBe(i);
        }
      }
    }
  });

  it('keeps glazed thresholds clear of piers at eye height on both approaches', () => {
    for (const p of [...gardens, ...stations]) {
      const end = p.use === 'hall' ? halls : market;
      for (const s of [-1, 1]) {
        const start = new Vector3(spanX(p.x) + 0.67, p.y + 2.67, p.z + s * (p.run + 10));
        const ray = new Raycaster(start, new Vector3(0, 0, -s), 0, 17);
        const hit = ray.intersectObject(end, true)[0];
        expect(hit?.object.name, p.x + '/' + p.z).toContain(
          p.use === 'hall' ? 'pavilion' : 'glass',
        );
      }
    }
  });

  it('uses the same walkable rise and tread across and along the narrowed hull', () => {
    const horizontal = market.children.filter((n) => /• (paving|ashlar)$/.test(n.name));
    for (const p of stations) {
      for (const side of [-1, 1]) {
        for (const across of [true, false]) {
          let floor = p.y;
          for (let i = 0; i <= 5; i++) {
            const d = (4.5 - i) * 0.32;
            const x = spanX(p.x) + (across ? side * (spanX(p.half) + 2.4 + d) : 0);
            const z = p.z + (across ? 0 : side * (p.run + 6.9 + d));
            const ray = new Raycaster(new Vector3(x, p.y + 1.6, z), new Vector3(0, -1, 0), 0, 1.7);
            const hit = ray.intersectObjects(horizontal, false)[0];
            expect(hit?.point.y).toBeCloseTo(floor + 0.18, 3);
            floor += 0.18;
          }
        }
      }
    }
  });
});
