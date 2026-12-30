import { Vector3 } from 'three/webgpu';
import { radial, type Skin } from './corona-geometry';

export function strut(
  surface: Skin,
  tint: number,
  a: Vector3,
  b: Vector3,
  width: number,
  depth = width,
) {
  const along = b.clone().sub(a).normalize();
  const ref = Math.abs(along.y) > 0.98 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
  const x = ref
    .cross(along)
    .normalize()
    .multiplyScalar(width / 2);
  const y = along
    .cross(x)
    .normalize()
    .multiplyScalar(depth / 2);
  const ends = [a, b].map((p) => [
    p.clone().sub(x).sub(y),
    p.clone().add(x).sub(y),
    p.clone().add(x).add(y),
    p.clone().sub(x).add(y),
  ]);
  const near = ends[0]!,
    far = ends[1]!;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    surface.face(tint, [near[i]!, near[j]!, far[j]!, far[i]!]);
  }
  surface.face(tint, near.toReversed());
  surface.face(tint, far);
}

export function riser(
  surface: Skin,
  tint: number,
  a: number,
  r: number,
  x: number,
  levels: readonly (readonly [y: number, w: number, d: number, shift?: number])[],
) {
  const rows = levels.map(([y, w, d, shift = 0]) =>
    [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ].map(([dx, dz]) => radial(a, r + shift + (dz! * d) / 2, y, x + (dx! * w) / 2)),
  );
  for (let i = 1; i < rows.length; i++) {
    const lower = rows[i - 1]!,
      upper = rows[i]!;
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      surface.face(tint, [lower[k]!, upper[k]!, upper[j]!, lower[j]!]);
    }
  }
  surface.face(tint, rows[0]!);
  surface.face(tint, rows.at(-1)!.toReversed());
}
