import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';

export function laminate({ bag }: VehicleContext) {
  const n = 384;
  const coat = new Uint8ClampedArray(n * n * 4);
  const elevation = new Float32Array(n * n);
  let state = 348;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296 - 0.5;
  }
  const rows = [0, 43, 77, 95, 126, 192, 252, 290, 314, 354, n];
  for (let j = 1; j < rows.length; j++) {
    const y0 = rows[j - 1]!,
      y1 = rows[j]!;
    const rail = y1 - y0 < 25;
    for (let x0 = 0; x0 < n;) {
      const x1 = Math.min(n, x0 + (rail ? 48 : random() > 0.23 && x0 <= n - 96 ? 96 : 48));
      const heat = random(),
        coatLot = random(),
        contact = rail || random() > 0.3;
      const sag = 0.042 * (random() - 0.2);
      for (let y = y0; y < y1; y++) {
        const press = random();
        const dy = Math.min(y - y0, y1 - 1 - y);
        const v = ((y - y0 + 0.5) / (y1 - y0) - 0.5) * 2;
        for (let x = x0; x < x1; x++) {
          const i = x + n * y,
            dx = Math.min(x - x0, x1 - 1 - x);
          const u = ((x - x0 + 0.5) / (x1 - x0) - 0.5) * 2;
          const edge = Math.min(dx, dy),
            grit = random();
          const seam = edge === 0,
            land = edge === 1;
          const recess = contact && Math.abs(dx - 5) < 2 && Math.abs(dy - 5) < 2;
          const cap = recess && dx === 5 && dy === 5;
          const keeper = rail && x - x0 >= 16 && x - x0 < 32 && dy >= 5;
          const groove = keeper && (x - x0 === 16 || x - x0 === 31 || dy === 5);
          const bend = (1 - u * u) * (1 - v * v) * sag;
          const cast = 0.826 + 0.103 * heat + 0.047 * coatLot + 0.025 * press + 0.037 * grit;
          const compression = Math.max(0, 1 - edge / 5);
          coat[4 * i] =
            255 *
            (seam
              ? 0.51
              : land
                ? 0.95
                : groove
                  ? 0.19
                  : cap
                    ? 0.91
                    : recess
                      ? 0.45
                      : keeper
                        ? 0.62
                        : cast - 0.049 * compression);
          coat[4 * i + 1] =
            255 *
            (seam
              ? 0.78
              : land
                ? 0.41
                : recess || keeper
                  ? 0.32
                  : 0.57 + 0.18 * coatLot + 0.043 * grit + 0.071 * compression);
          elevation[i] =
            (seam
              ? -0.12
              : land
                ? 0.04
                : groove
                  ? -0.14
                  : cap
                    ? 0.09
                    : recess
                      ? -0.07
                      : keeper
                        ? 0.049
                        : bend) +
            grit * 0.008 +
            press * 0.006;
        }
      }
      x0 = x1;
    }
  }
  const h = (x: number, y: number) => elevation[((y + n) % n) * n + ((x + n) % n)]!;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x);
      coat[i + 2] = 127.5 + 167 * (h(x - 1, y) - h(x + 1, y));
      coat[i + 3] = 127.5 + 167 * (h(x, y - 1) - h(x, y + 1));
    }
  const map = bag.track(new T.DataTexture(new Uint8Array(coat.buffer), n, n));
  map.name = 'Selene · bonded facing and inset clips';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}
