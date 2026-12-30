import { addRoofPlant } from './roof-detail';
import { readFootprints, type Footprint } from './footprints';
import { roofContext, roofProfile } from './roof-profiles';
import { Earcut } from 'three/src/extras/Earcut.js';

export interface CityMesh {
  vertices: Float32Array;
  indices: Uint16Array;
}
export const CITY_STRIDE = 10;
const MAX_VERTICES = 22_000;
export const NEARBY_DATUM = 1024;
export type Point3 = readonly [x: number, y: number, z: number];

export function cityGeometry() {
  const vertices: number[] = [],
    indices: number[] = [];
  function vertex(
    point: Point3,
    normal: Point3,
    x: number,
    z: number,
    height: number,
    surface: number,
  ) {
    const i = vertices.length / CITY_STRIDE;
    vertices.push(...point, ...normal, x, z, height, surface);
    return i;
  }
  function quad(
    a: Point3,
    b: Point3,
    c: Point3,
    d: Point3,
    n: Point3,
    x: number,
    z: number,
    h: number,
    style: number,
  ) {
    const i = vertex(a, n, x, z, h, style);
    vertex(b, n, x, z, h, style);
    vertex(c, n, x, z, h, style);
    vertex(d, n, x, z, h, style);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function finish(): CityMesh {
    if (vertices.length / CITY_STRIDE > 65535)
      throw new RangeError('City mesh exceeds a single index buffer');
    return { vertices: Float32Array.from(vertices), indices: Uint16Array.from(indices) };
  }
  return { vertices, indices, vertex, quad, finish };
}
export type CityBuilder = ReturnType<typeof cityGeometry>;

function roof(mesh: CityBuilder, offset: number, flat: number[], holes: number[]) {
  const triangles = Earcut.triangulate(flat, holes);
  for (let j = 0; j < triangles.length; j += 3) {
    const a = triangles[j]!,
      b = triangles[j + 1]!,
      c = triangles[j + 2]!;
    const abx = flat[2 * b]! - flat[2 * a]!,
      abz = flat[2 * b + 1]! - flat[2 * a + 1]!;
    const acx = flat[2 * c]! - flat[2 * a]!,
      acz = flat[2 * c + 1]! - flat[2 * a + 1]!;
    if (abx * acz - abz * acx > 1e-6) mesh.indices.push(offset + a, offset + c, offset + b);
  }
}

export function extrude(
  mesh: CityBuilder,
  site: Footprint,
  plan: ReturnType<typeof roofProfile>,
  datum = 0,
) {
  const { flat, holes, height: h, base, x, z, style } = site;
  const { eave, deck, inset, ridge } = plan;
  const count = flat.length / 2;
  const offset = mesh.vertices.length / CITY_STRIDE;
  const top = offset + count;
  const bottom = base > 0 ? base : -13;
  const cap = top + count;
  const next = (i: number) => (i + 1) % count;
  const ridgeIndex = (i: number) => (i === ridge || i === next(ridge) ? 0 : 1);
  const ridgePoint = (i: number, axis: number) => {
    const k = ridge + ridgeIndex(i) * 2;
    const a = flat[2 * (k % count) + axis]!,
      b = flat[2 * next(k) + axis]!;
    return (a + b) * 0.5;
  };
  const capCoord = (i: number, axis: number) => {
    if (plan.rim) return plan.rim[2 * i + axis]!;
    const u = ridge === -1 ? flat[i * 2 + axis]! : ridgePoint(i, axis);
    return u + ((axis === 0 ? x : z) - u) * inset;
  };
  const ringEnds = [...holes, count];
  for (let layer = 0; layer < (inset > 0 ? 3 : 2); layer++) {
    let start = 0;
    for (const end of ringEnds) {
      for (let i = start; i < end; i++) {
        const j = i + 1 === end ? start : i + 1;
        const x0 = flat[2 * i]!,
          z0 = flat[2 * i + 1]!;
        const dx = flat[2 * j]! - x0,
          dz = flat[2 * j + 1]! - z0;
        if (layer === 0) {
          const length = Math.hypot(dx, dz) || 1;
          mesh.vertex([x0, bottom, z0], [dz / length, 0, -dx / length], x, z, eave + datum, style);
          mesh.indices.push(offset + i, top + i, top + j, offset + i, top + j, offset + j);
        } else if (layer === 1) {
          if (inset === 0) mesh.vertex([x0, eave, z0], [0, 1, 0], x, z, h + datum, style);
          else {
            const rise = deck - eave;
            const y = (x0 - capCoord(i, 0)) * dz - (z0 - capCoord(i, 1)) * dx;
            const length = Math.hypot(dz * rise, y, dx * rise) || 1;
            mesh.vertex(
              [x0, eave, z0],
              [(rise * dz) / length, y / length, (-rise * dx) / length],
              x,
              z,
              h + datum,
              style,
            );
            const a = cap + (ridge === -1 ? i : ridgeIndex(i));
            const b = cap + (ridge === -1 ? j : ridgeIndex(j));
            mesh.indices.push(top + i, b, top + j);
            if (a !== b) mesh.indices.push(top + i, a, b);
          }
        } else if (ridge === -1 || i < 2) {
          const corner = ridge === -1 ? i : (ridge + i * 2) % count;
          mesh.vertex(
            [capCoord(corner, 0), deck, capCoord(corner, 1)],
            [0, 1, 0],
            x,
            z,
            h + datum,
            style,
          );
        }
      }
      start = end;
    }
  }
  if (ridge === -1) roof(mesh, inset === 0 ? top : cap, plan.rim ?? flat, holes);
}

export function cityBlocks(
  bytes: ArrayBuffer,
  metres: number,
  key: string,
  nearby?: CityBuilder,
): CityMesh {
  const mesh = cityGeometry();
  const roofs: { site: Footprint; deck: number }[] = [];
  const context = roofContext(key);
  for (const site of readFootprints(bytes, metres, key)) {
    const { flat, height, base, holes, seed } = site;
    const count = flat.length / 2;
    const plan = roofProfile(site, context);
    const cost = count * 2 + (plan.inset === 0 ? 0 : plan.ridge === -1 ? count : 2);
    if (mesh.vertices.length / CITY_STRIDE + cost > MAX_VERTICES) {
      if (nearby && nearby.vertices.length / CITY_STRIDE + cost <= 12000)
        extrude(nearby, site, plan, NEARBY_DATUM);
      continue;
    }
    extrude(mesh, site, plan);
    if (
      base === 0 &&
      height >= 36 &&
      count <= 22 &&
      !holes.length &&
      roofs.length < 64 &&
      seed > 0.17
    )
      roofs.push({ site, deck: plan.deck });
  }
  for (const { site, deck } of roofs) {
    if (mesh.vertices.length / CITY_STRIDE + 80 > MAX_VERTICES + 3360) break;
    addRoofPlant(mesh, site.flat, site.x, site.z, deck, site.seed);
  }
  return mesh.finish();
}
