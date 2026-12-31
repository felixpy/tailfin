import { MathUtils, MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import { dFdx, dFdy, fwidth, mix, uv, uniform, vec2, vec3 } from 'three/tsl';
import { decodedPaint } from '@/plugins/sdk/surface';
import { finishMap } from './corona-texel';
import { suiteDepth } from './suite-depth';
import type { ShipContext } from './spec';

function stations(ctx: ShipContext) {
  return finishMap(ctx, 1024, 224, (u, v) => {
    const x = u / 64,
      y = v / 64;
    const bay = Math.floor((x + 2) / 4) % 4;
    const offset = ((x + 2) % 4) - 2;
    const w = offset + [0, 0.58, 0.217, -0.553][bay]!;
    const a = Math.abs(w);
    const join = Math.min(x % 0.5, 0.5 - (x % 0.5));
    const pane = Math.abs(offset) < 1.57 && y > 0.21 && y < 2.32;
    const slat = 0.013 * Math.sin(72 * x) * Math.sin(100 * x + 17 * y);
    const bounce = (1 / (1 + w * w * 1.8)) * Math.min(1, Math.max(0, (y - 0.91) * 0.83));
    let lining = (pane ? 0.089 : 0.145) + slat + 0.218 * bounce;
    if (join < 0.016 || (y > 2.35 && y < 2.4)) lining *= 0.36;
    if (y < 0.09 || y > 2.77) lining *= 0.31;
    if (bay === 2 && pane) lining = Math.abs(offset) < 0.682 ? 0.145 : 0.046;
    const dx = Math.max(0, a - 0.742);
    const dy = y - 2.296;
    const lamp =
      bay === 2
        ? 0
        : a < 0.743 && Math.abs(dy) < 0.029
          ? 0.99
          : 0.078 / (1 + (dx * dx + dy * dy) * 125);

    let surface = 0,
      alpha = 0;
    if (bay !== 2) {
      const count = bay === 0 ? 3 : 2;
      const half = count * 0.303;
      if (a < half + 0.23 && y < 0.78) {
        alpha = 1;
        surface = y > 0.689 ? (y > 0.753 ? 0.494 : 0.26) : a > half + 0.045 ? 0.119 : 0.061;
        if (y > 0.7 && y < 0.729 && a < half) surface = a % 0.088 > 0.022 ? 0.172 : 0.519;
      }
      const section = w + half;
      const s = (section % 0.606) - 0.303;
      const t = y - 1.042;
      if (a < half && Math.abs(s) < 0.047 && y > 0.711 && y < 1.081) {
        alpha = 1;
        surface = 0.113;
      }
      if (a < half && Math.abs(s) < 0.288 && Math.abs(t) < 0.19) {
        alpha = 1;
        surface = t < -0.168 ? 0.137 : 0.045;
        if (Math.abs(s) < 0.268 && Math.abs(t) < 0.158) {
          const display = Math.floor(section / 0.606) + bay;
          const scope = Math.hypot(t, s + 0.057);
          const plot = Math.abs(Math.sin(t * 43 + s * 6)) + Math.sin(36 * s + 8 * t);
          surface = 0.541 + 0.032 * Math.cos(t * 13);
          if (display === 4) surface = 0.118;
          else if (s > 0.112) surface = (t + 0.162) % 0.054 > 0.019 ? 0.684 : 0.549;
          else if (display === 2) {
            const track = Math.sin(s * 18) * 0.059 + Math.cos(s * 53) * 0.012;
            if (Math.abs(t - track) < 0.009) surface = 0.881;
            else if (t < track) surface += 0.065;
            else if ((s + 0.273) % 0.098 < 0.012) surface += 0.041;
          } else if (
            (scope < 0.14 && scope % 0.058 < 0.012) ||
            Math.abs(t) < 0.009 ||
            Math.abs(s + 0.048) < 0.008
          )
            surface = 0.797;
          else if (plot > 1.78) surface = 0.826;
        }
      }
    }
    return [lining, surface, alpha, lamp];
  });
}

export function pressurePanel(ctx: ShipContext, smudge: Node<'float'>, reflection: Node<'vec3'>) {
  const material = ctx.bag.track(
    new MeshStandardNodeMaterial({
      name: 'Corona · glazing',
      metalness: 0.118,
      envMapIntensity: 0.584,
    }),
  );
  const day = uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -9, 14),
  );
  const map = stations(ctx);
  const p = uv();
  const { slope } = suiteDepth(p, vec2(1));
  const pixel = fwidth(p).length();
  const scale = vec2(16, 3.5);
  const grad = p.div(scale);
  const sample = (z: number) => {
    const ray = p.add(slope.mul(z));
    const coord = vec2(ray.x, ray.y.clamp(0.018, 3.46)).div(scale);
    return map.sample(coord).grad(dFdx(grad), dFdy(grad));
  };
  const rear = sample(5.35);
  const desk = sample(1.91);
  const lamp = sample(2.42);
  const warmth = vec3(1, 0.655, 0.371);
  const cabin = mix(warmth.mul(0.418), vec3(0.686, 0.701, 0.739), day);
  const indirect = rear.r.pow2().mul(cabin).mul(0.435);
  const fixture = lamp.a.pow2().add(lamp.a.mul(0.114)).mul(warmth).mul(1.24);
  const level = desk.g.div(desk.b.max(0.017));
  const display = level
    .sub(0.514)
    .max(0)
    .mul(vec3(0.122, 0.356, 0.482));
  const gear = level.min(0.486).pow2().mul(warmth).mul(0.531).add(display);
  const interior = mix(indirect.add(fixture), gear, desk.b);
  const edge = p.y.min(p.y.oneMinus().add(2.04));
  const ceramic = edge.smoothstep(0.097, 0.173);
  const oblique = slope.length().smoothstep(0.38, 2.8);
  const scatter = pixel.smoothstep(0.037, 0.593);
  const transmit = oblique.mul(0.76).oneMinus().mul(ceramic);
  const spec = reflection.mul(scatter.mul(0.51).oneMinus()).mul(1.37);
  material.colorNode = decodedPaint.mul(ceramic.mul(0.54).add(0.27));
  material.roughnessNode = scatter.mul(0.203).add(smudge).add(0.113).max(0.087);
  material.emissiveNode = spec.add(interior.mul(transmit).mul(decodedPaint.mul(1.96).add(0.922)));
  return material;
}
