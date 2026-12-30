import type { Mesh } from 'three/webgpu';
import { station } from './plan';

export function fitStock({ geometry }: Mesh, gate: boolean) {
  const p = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const coat = geometry.getAttribute('coat');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const layer = coat.getZ(i);
    const y = p.getY(i),
      z = p.getZ(i);
    const r = color.getX(i),
      g = color.getY(i),
      b = color.getZ(i);
    const rough = coat.getX(i);
    const u = uv.getX(i),
      v = uv.getY(i);
    if (layer === 3) {
      const cut = Math.round(r * 255);
      const rail = rough < 0.26;
      const leaf = (cut & 1) === 0 ? 1 : -1;
      uv.setXY(i, u * 0.84 + (cut % 7) * 0.221, leaf * v * 0.59 + (cut % 11) * 0.193);
      color.setXYZ(
        i,
        r * (gate ? 0.77 : 0.94),
        g * (gate ? 0.96 : 1.045),
        b * (gate ? 1.18 : 1.09),
      );
      coat.setX(i, rail ? 0.193 : rough - 0.042 + (cut % 4) * 0.012);
    } else if (layer === 5) {
      const slab = Math.round(g * 255);
      const counter = rough < 0.25;
      const floor = !counter && rough < 0.3;
      const span = counter ? 0.86 : 1.46;
      uv.setXY(i, u * span + (slab % 7) * 0.294, v * span + (slab % 5) * 0.131);
      color.setXYZ(i, r * (gate ? 0.835 : 0.91), g * 0.952, b * (gate ? 1.09 : 1.028));
      if (floor || counter) coat.setX(i, counter ? 0.176 : 0.21 + (slab % 4) * 0.012);
    } else if (layer === 1) {
      const golden = r > b * 1.55;
      const kick = y < 0.28 && z >= station.hatch;
      const dark = g < 0.074;
      if (golden) {
        color.setXYZ(i, r * 1.05, g * 0.956, b * 0.86);
        coat.setY(i, 0.84);
      }
      coat.setX(i, Math.max(0.161, rough - (dark ? 0.049 : 0.078)) + (kick ? 0.053 : 0));
      uv.setY(i, v * 2.73);
    } else if (layer === 2 && p.getX(i) < -1.3 && z > 12.08 && y > 0.996) {
      const lower = r > g;
      color.setXYZ(
        i,
        r * (lower ? 0.294 : 0.74),
        g * (lower ? 0.288 : 0.59),
        b * (lower ? 0.501 : 0.672),
      );
      coat.setX(i, lower ? 0.467 : 0.411);
    } else if (
      layer === 0 &&
      p.getX(i) > 1.795 &&
      p.getX(i) < 2.229 &&
      z > 12.07 &&
      z < 12.561 &&
      y > 1.021 &&
      y < 1.561
    ) {
      if (g > r * 1.1) {
        color.setXYZ(i, r * 1.31, g * 1.245, b * 1.02);
        coat.setW(i, 0.161);
      } else if (r > 0.53) {
        coat.setW(i, 0.062);
      }
    } else if (layer === 4) {
      uv.setXY(i, u * 1.945, v * 1.612);
      if (y < 1.23) {
        color.setXYZ(i, r * 1.17, g * (gate ? 0.94 : 1.08), b * (gate ? 1.18 : 0.95));
      }
    } else if (layer === 0 && Math.abs(coat.getW(i) - 2.04) < 0.01) {
      color.setXYZ(i, r * 0.98, g * 0.856, b * 0.776);
      coat.setW(i, 1.38);
    } else if (layer === 0 && coat.getW(i) === 0 && coat.getY(i) > 0.2) {
      coat.setX(i, 0.223);
      color.setXYZ(i, r * 0.64, g * 0.796, b * 0.86);
    }
  }
}
