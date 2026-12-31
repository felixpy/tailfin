import { type Color, Vector3 } from 'three/webgpu';
import { type Skin, tone } from './corona-geometry';

export type Station = readonly [
  aft: number,
  center: number,
  halfBeam: number,
  crown: number,
  base: number,
];
export type Profile = readonly (readonly [x: number, y: number])[];
export type Frame = (x: number, y: number, z: number) => Vector3;

export function frame(x0 = 0, y0 = 0, z0 = 0, yaw = 0): Frame {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return (x, y, z) => new Vector3(x0 + x * c + z * s, y0 + y, z0 - x * s + z * c);
}

const world = frame();
export const chine: Profile = [
  [-1, 0.44],
  [-0.92, 0.72],
  [-0.69, 0.93],
  [-0.46, 1],
  [0.46, 1],
  [0.69, 0.93],
  [0.92, 0.72],
  [1, 0.44],
  [0.81, 0.06],
  [0.54, 0],
  [-0.54, 0],
  [-0.81, 0.06],
];
export const slab: Profile = [
  [-1, 0.25],
  [-1, 0.77],
  [-0.89, 1],
  [0.89, 1],
  [1, 0.77],
  [1, 0.25],
  [0.91, 0],
  [-0.91, 0],
];

function fairingNormals(rings: Vector3[][]) {
  return rings.map((row, i) =>
    row.map((p, k) => {
      const aft = new Vector3();
      if (i)
        aft.add(
          p
            .clone()
            .sub(rings[i - 1]![k]!)
            .normalize(),
        );
      if (i + 1 < rings.length) aft.add(rings[i + 1]![k]!.clone().sub(p).normalize());
      const left = row[(k + row.length - 1) % row.length]!;
      const right = row[(k + 1) % row.length]!;
      const section = p.clone().sub(left).normalize().add(right.clone().sub(p).normalize());
      return aft.cross(section).normalize();
    }),
  );
}

export function loft(
  skin: Skin,
  colour: number | Color,
  stations: readonly Station[],
  place = world,
  profile = chine,
) {
  const rings = stations.map(([z, x, r, top, base]) =>
    profile.map(([a, b]) => place(x + r * a, base + (top - base) * b, z)),
  );
  const tint = tone(colour);
  const heel = tone(colour, 0.54);
  const shoulder = tone(colour, 0.85);
  const smooth =
    profile === chine && stations.at(-1)![0] - stations[0]![0] > 90
      ? fairingNormals(rings)
      : undefined;
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1]!;
    const b = rings[i]!;
    for (let k = 0; k < a.length; k++) {
      const j = (k + 1) % a.length;
      const lift = profile[k]![1] + profile[j]![1];
      const c = lift < 0.72 ? heel : lift < 1.51 ? shoulder : tint;
      if (smooth && k < 7) {
        const u = Math.max(1, Math.round(a[k]!.distanceTo(b[k]!) / 93));
        const v = Math.max(1, Math.round(a[k]!.distanceTo(a[j]!) / 68));
        const id = skin.vertex(a[k]!, smooth[i - 1]![k]!, c, 0, 0);
        skin.vertex(a[j]!, smooth[i - 1]![j]!, c, 0, v);
        skin.vertex(b[k]!, smooth[i]![k]!, c, u, 0);
        skin.vertex(b[j]!, smooth[i]![j]!, c, u, v);
        skin.strip(id);
      } else skin.face(c, [a[k]!, b[k]!, b[j]!, a[j]!]);
    }
  }
  skin.face(colour, rings[0]!);
  skin.face(colour, rings.at(-1)!.toReversed());
}

export function rail(
  skin: Skin,
  tint: number | Color,
  place: Frame,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  length: number,
) {
  loft(
    skin,
    tint,
    [
      [z - length / 2, x, width / 2, y + height / 2, y - height / 2],
      [z + length / 2, x, width / 2, y + height / 2, y - height / 2],
    ],
    place,
    slab,
  );
}
