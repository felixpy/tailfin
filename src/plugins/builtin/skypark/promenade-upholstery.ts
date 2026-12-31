import { MathUtils, Vector3, type BufferGeometry } from 'three/webgpu';
import { promenade } from './promenade-layout';

const { smoothstep } = MathUtils;
const load = [0.46, 0.12, 0.28, 1] as const;
const center = [0.034, -0.049, 0.072, -0.064] as const;

function falloff(u: number, v: number) {
  return Math.exp(-u * u - v * v);
}

function base(x: number, y: number, z: number) {
  const u = x - (z - 0.76) * 0.14;
  const pad = falloff(u / 0.261, (z - 0.838) / 0.254);
  const left = falloff((u + 0.118) / 0.089, (z - 1.077) / 0.172);
  const right = falloff((u - 0.109) / 0.109, (z - 1.052) / 0.186);
  const set = 0.026 * pad + 0.013 * left + 0.009 * right;
  return -set * smoothstep(y, 0.33, 0.473) * (1 - smoothstep(y, 0.527, 0.62));
}

function back(x: number, y: number, z: number) {
  const u = x - (y - 0.77) * 0.104;
  const crease = falloff(u / 0.187, (y - 0.961 + 0.065 * u) / 0.064);
  const pad = falloff(u / 0.236, (y - 0.889) / 0.213);
  const shoulder = falloff((u + 0.028) / 0.242, (y - 1.166) / 0.208);
  return (
    -(0.015 * pad + 0.009 * crease + 0.013 * shoulder) *
    smoothstep(z, 0.316, 0.452) *
    smoothstep(y, 0.704, 0.788)
  );
}

export function settleLeather(g: BufferGeometry) {
  const cut = g.getAttribute('joinery'),
    coat = g.getAttribute('coat'),
    tint = g.getAttribute('color'),
    uv = g.getAttribute('uv'),
    positions = g.getAttribute('position'),
    normals = g.getAttribute('normal');
  const point = new Vector3(),
    radial = new Vector3(),
    up = new Vector3(0, 1, 0),
    normal = new Vector3(),
    gradient = new Vector3();
  const step = 0.001;
  for (let i = 0; i < cut.count; i++) {
    if (coat.getZ(i) !== 2) continue;
    const x = cut.getX(i),
      y = cut.getY(i),
      z = cut.getZ(i);
    if (y <= 0.33 || (y > 0.62 && z <= 0.315)) continue;
    const index = Math.floor(x / 0.875) + 2;
    const force = load[index];
    if (force === undefined) continue;
    const station = (index - 1.5) * 0.875;
    const u = x - station - center[index]!;
    const bottom = y <= 0.62;
    const bend = bottom ? base : back;
    const set = bend(u, y, z);
    point.fromBufferAttribute(positions, i);
    radial.set(point.x, 0, point.z).normalize();
    const axis = bottom ? up : radial.setY(0.71);
    const a = ((bend(u + step, y, z) - set) / step) * (promenade.inside / (promenade.inside + z));
    const b = (bend(u, y + step, z) - set) / step;
    const c = (bend(u, y, z + step) - set) / step;
    gradient
      .set(radial.z * a + radial.x * c, b, -radial.x * a + radial.z * c)
      .multiplyScalar(force);
    normal.fromBufferAttribute(normals, i);
    normal.addScaledVector(gradient, -normal.dot(axis) / (1 + gradient.dot(axis))).normalize();
    point.addScaledVector(axis, force * set);
    normals.setXYZ(i, normal.x, normal.y, normal.z);
    positions.setXYZ(i, point.x, point.y, point.z);

    const wear = bottom
      ? falloff((u + 0.055) / 0.228, (z - 1.001) / 0.214) * smoothstep(y, 0.381, 0.487)
      : falloff(u / 0.214, (y - 0.948) / 0.185) * smoothstep(z, 0.32, 0.442);
    const polish = force * wear;
    coat.setX(i, coat.getX(i) - 0.117 * polish);
    tint.setXYZ(
      i,
      tint.getX(i) * (1 - 0.086 * polish),
      tint.getY(i) * (1 - 0.159 * polish),
      tint.getZ(i) * (1 - 0.19 * polish),
    );
    if (y < 0.536 && z > 0.82)
      uv.setXY(i, x / 0.263, (z + Math.max(0, 0.5 - y) * smoothstep(z, 0.82, 1.03)) / 0.286);
  }
}
