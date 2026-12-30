import { describe, expect, it } from 'vitest';
import { PbfWriter } from 'pbf';
import { BoxGeometry, Mesh, PerspectiveCamera, Scene, Vector2, Vector3 } from 'three/webgpu';
import {
  cityBlocks,
  CITY_STRIDE,
  cityGeometry,
  extrude,
  NEARBY_DATUM,
} from '@/world/city/city-geometry';
import { readFootprints, type Footprint } from '@/world/city/footprints';
import { MANSARD, roofContext, roofProfile } from '@/world/city/roof-profiles';
import { createBlockVisibility, nearbyRadius, type Block } from '@/world/city/city-lod';
import { shadowTexel } from '@/world/city/city-shadows';

const pitched = { pitch: 1, steep: 1 };
const equatorTile = '14/8192/8192';

function blocks(rings: number[][], height = 11) {
  const writer = new PbfWriter();
  writer.writeMessage(
    3,
    (_, layer) => {
      layer.writeStringField(1, 'building');
      layer.writeVarintField(15, 2);
      layer.writeStringField(3, 'render_height');
      layer.writeMessage(4, (h, tag) => tag.writeVarintField(5, h), height);
      layer.writeMessage(
        2,
        (_value, item) => {
          item.writeVarintField(1, 5042);
          item.writeVarintField(3, 3);
          item.writePackedVarint(2, [0, 0]);
          const paths: number[] = [];
          const prev = [0, 0];
          for (const ring of rings) {
            paths.push(9);
            for (let i = 0; i < ring.length; i++) {
              if (i === 2) paths.push((ring.length / 2 - 1) * 8 + 2);
              const diff = ring[i]! - prev[i % 2]!;
              prev[i % 2] = ring[i]!;
              paths.push((diff << 1) ^ (diff >> 31));
            }
            paths.push(15);
          }
          item.writePackedVarint(4, paths);
        },
        0,
      );
    },
    0,
  );
  return writer.finish().slice().buffer;
}

function rectangular(x: number, z: number, w = 18, d = 14) {
  return [x, z, x + w, z, x + w, z + d, x, z + d];
}
function site(overrides: Partial<Footprint> = {}): Footprint {
  return {
    flat: rectangular(0, 0),
    holes: [],
    height: 12,
    base: 0,
    x: 9,
    z: 7,
    seed: 0.32,
    style: 0.32,
    weight: 1,
    ...overrides,
  };
}

describe('Urban geometry', () => {
  it('separates disjoint buildings in one feature and keeps the same materials across origin shifts', () => {
    const data = blocks([rectangular(20, 25), rectangular(44, 40), rectangular(76, 61)]);
    const a = readFootprints(data, 4096, equatorTile);
    const b = readFootprints(data, 4014, equatorTile);
    expect(a).toHaveLength(3);
    expect(new Set(a.map((r) => r.style)).size).toBe(3);
    expect(a.map((r) => r.seed)).toEqual(b.map((r) => r.seed));
    expect(a.map((r) => r.x).toSorted((x, y) => x - y)).toEqual([29, 53, 85]);
    expect(a.every((r) => r.height === 11)).toBe(true);
    expect(cityBlocks(data, 4096, equatorTile).indices.length).toBeGreaterThanOrEqual(90);
  });
  it('favours continuous street roofs while excluding courtyards and retaining the skyline', () => {
    const hollow = rectangular(52, 36, 28, 28);
    const court = [54, 38, 54, 62, 78, 62, 78, 38];
    const solid = rectangular(4, 5, 15, 14);
    const [block, courtyard] = readFootprints(
      blocks([hollow, court, solid], 22),
      4096,
      equatorTile,
    );
    expect(block?.flat).toEqual(solid);
    expect(courtyard?.holes).toEqual([4]);
    const [tower] = readFootprints(blocks([rectangular(10, 12, 6, 7)], 81), 4096, equatorTile);
    expect(tower!.weight).toBeGreaterThan(block!.weight);
  });
  it('assigns buffered copies of an unclipped building to one tile only', () => {
    expect(readFootprints(blocks([rectangular(4087, 20)]), 4096, equatorTile)).toHaveLength(0);
    expect(readFootprints(blocks([rectangular(-9, 20)]), 4096, '14/8193/8192')).toHaveLength(1);
  });
  it('leaves open courtyards and does not top elevated parts or concave plans with an inferred pitch', () => {
    const flat = [0, 0, 14, 0, 14, 12, 0, 12];
    const courtyard = [4, 3, 4, 9, 10, 9, 10, 3];
    const data = blocks([flat, courtyard]);
    const [building] = readFootprints(data, 4096, equatorTile);
    expect(building?.holes).toEqual([4]);
    expect(roofProfile(building!, pitched).inset).toBe(0);
    expect(roofProfile(site({ base: 4 }), pitched).inset).toBe(0);
    expect(
      roofProfile(site({ flat: [0, 0, 10, 0, 10, 2, 2, 2, 2, 10, 0, 10] }), pitched).inset,
    ).toBe(0);
    const { vertices: v, indices: ix } = cityBlocks(data, 4096, equatorTile);
    let area = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i]! * CITY_STRIDE,
        b = ix[i + 1]! * CITY_STRIDE,
        c = ix[i + 2]! * CITY_STRIDE;
      if (v[a + 4] === 1)
        area +=
          ((v[b + 2]! - v[a + 2]!) * (v[c]! - v[a]!) - (v[c + 2]! - v[a + 2]!) * (v[b]! - v[a]!)) *
          0.5;
    }
    expect(area).toBe(14 * 12 - 6 * 6);
  });
  it.each([
    ['hip', 12, 10],
    ['mansard', 21, 12],
    ['parapet', 50, 12],
    ['flat', 31, 8],
  ] as const)(
    'keeps the mapped height, shared edges and provoking normals on %s roofs',
    (_shape, height, vertices) => {
      const lot = site({ height });
      const mesh = cityGeometry();
      extrude(mesh, lot, roofProfile(lot, pitched));
      const { vertices: v, indices: ix } = mesh.finish();
      expect(v.length / CITY_STRIDE).toBe(vertices);
      const points = Array.from({ length: vertices }, (_, i) =>
        new Vector3().fromArray(v, i * CITY_STRIDE),
      );
      expect(Math.max(...points.map((pt) => pt.y))).toBeCloseTo(height, 4);
      const edges = new Map<string, number>();
      for (let i = 0; i < ix.length; i += 3) {
        const [a, b, c] = [ix[i]!, ix[i + 1]!, ix[i + 2]!] as const;
        const normal = new Vector3().fromArray(v, a * CITY_STRIDE + 3);
        const face = points[b]!.clone()
          .sub(points[a]!)
          .cross(points[c]!.clone().sub(points[a]!))
          .normalize();
        expect(normal.dot(face)).toBeCloseTo(1, 6);
        for (const [j, k] of [
          [a, b],
          [b, c],
          [c, a],
        ] as const) {
          if (points[j]!.y < 0 && points[k]!.y < 0) continue;
          const edge = [Math.min(j, k), Math.max(j, k)].join();
          edges.set(edge, (edges.get(edge) ?? 0) + 1);
        }
      }
      expect([...edges.values()].every((n) => n === 2)).toBe(true);
    },
  );
  it('retains the tile and index budget on dense blocks', () => {
    const lots = Array.from({ length: 4000 }, (_, i) =>
      rectangular((i % 100) * 25, Math.floor(i / 100) * 21),
    );
    const nearby = cityGeometry();
    const { vertices, indices } = cityBlocks(blocks(lots), 4096, equatorTile, nearby);
    const infill = nearby.finish();
    expect(infill.vertices.length / CITY_STRIDE).toBeGreaterThan(9000);
    expect(infill.vertices.length / CITY_STRIDE).toBeLessThanOrEqual(12000);
    expect(
      infill.indices.every(
        (i) =>
          i < infill.vertices.length / CITY_STRIDE &&
          infill.vertices[i * CITY_STRIDE + 8]! > NEARBY_DATUM,
      ),
    ).toBe(true);
    expect(vertices.length / CITY_STRIDE).toBeGreaterThan(21000);
    expect(vertices.length / CITY_STRIDE).toBeLessThanOrEqual(22000);
    expect(indices.every((i) => i < vertices.length / CITY_STRIDE)).toBe(true);
  });
  it('holds the shadow footprint steady through small altitude changes and recovers wide coverage at cruise', () => {
    expect(shadowTexel(50, 6)).toBe(1.5);
    const width = shadowTexel(1000, 6);
    expect(shadowTexel(1018, width)).toBe(width);
    expect(shadowTexel(7000, width)).toBe(6);
  });
  it('limits steep folded roofs to plausible forms and regional contexts', () => {
    const folded = site({ height: 23, flat: [0, 0, 21, 0, 21, 9, 13, 9, 13, 18, 0, 18] });
    const paris = roofContext('14/8298/5636');
    const manhattan = roofContext('14/4823/6159');
    const plan = roofProfile(folded, paris);
    expect(plan.rim).toHaveLength(12);
    const mesh = cityGeometry();
    extrude(mesh, folded, plan, NEARBY_DATUM);
    const normalY = MANSARD.setback / Math.hypot(MANSARD.rise, MANSARD.setback);
    for (let i = 6; i < 12; i++) {
      const offset = i * CITY_STRIDE;
      expect(mesh.vertices[offset + 1]).toBeCloseTo(folded.height - MANSARD.rise, 4);
      expect(mesh.vertices[offset + 4]).toBeCloseTo(normalY, 4);
      expect(mesh.vertices[offset + 8]).toBe(NEARBY_DATUM + folded.height);
    }
    expect(roofProfile(folded, manhattan).inset).toBe(0);
    const narrow = site({ height: 23, flat: [0, 0, 14, 0, 14, 2, 2, 2, 2, 14, 0, 14] });
    expect(roofProfile(narrow, paris).inset).toBe(0);
  });
  it('renders reflected blocks behind the camera but releases distant infill after rebasing', () => {
    const scene = new Scene();
    const camera = new PerspectiveCamera(52, 1, 0.1, 10_000);
    const block: Block = new Mesh(new BoxGeometry(90, 35, 90));
    block.geometry.computeBoundingBox();
    block.position.set(0, 0, 200);
    block.infill = { vertices: new Float32Array(0), indices: new Uint16Array(0) };
    const pass = createBlockVisibility(scene, () => new Mesh(new BoxGeometry()));
    pass.prepare(block, new Vector2(0, 0), nearbyRadius(200));
    expect(scene.children).toHaveLength(1);
    expect(block.nearby?.position).toEqual(block.position);
    let disposed = false;
    block.nearby?.geometry.addEventListener('dispose', () => {
      disposed = true;
    });
    pass.cull(camera, [block]);
    expect(block.visible).toBe(false);
    expect(block.nearby?.visible).toBe(false);
    pass.prepare(block, new Vector2(0, 0), nearbyRadius(205));
    expect(block.visible).toBe(true);
    block.position.z = -300;
    pass.prepare(block, new Vector2(0, 0), nearbyRadius(205));
    pass.cull(camera, [block]);
    expect(block.visible).toBe(true);
    expect(block.nearby?.visible).toBe(true);
    expect(block.nearby?.position.z).toBe(-300);
    pass.prepare(block, new Vector2(0, 0), nearbyRadius(3000));
    expect(disposed).toBe(true);
    expect(scene.children).toHaveLength(0);
  });
});
