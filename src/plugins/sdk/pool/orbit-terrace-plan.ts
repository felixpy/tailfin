import { MathUtils } from 'three/webgpu';

export const terrace = {
  first: -4.58,
  going: 0.43,
  rise: 0.18,
  left: 0.85,
  right: 2.65,
  end: -7.86,
  turn: 0.412,
};
const { first, going, rise, left, right, end, turn } = terrace;
export const landingHeight = 6 * rise;

export function terraceLevel(x: number, z: number, blend = 0, ahead = 0) {
  if (x > first + blend + ahead || z < end - blend - ahead) return 0;
  const flight = z >= left && z <= right;
  const spacing = flight ? 1 : 2;
  let y = 0;
  for (let i = 0; i < 6; i += spacing) {
    const depth = Math.min(first - going * i - x, z - (end + turn * (i / 2)));
    if (depth < -blend - ahead) break;
    y += spacing * rise * (blend || ahead ? MathUtils.smoothstep(depth, -blend - ahead, blend) : 1);
  }
  return y;
}

export function terraceApproach(x: number, z: number) {
  const across = Math.min(first - x, z - end);
  const top = Math.min(first - 5 * going - x, z - end - 2 * turn);
  return MathUtils.smoothstep(across, -0.82, -0.29) * (1 - MathUtils.smoothstep(top, 0.24, 0.81));
}

export function byHandrail(x: number, z: number) {
  return Math.hypot(x - MathUtils.clamp(x, -7.45, -4.78), z - (right - 0.045)) < 0.29;
}
