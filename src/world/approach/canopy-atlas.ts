export function noise(seed: number) {
  let n = seed | 0;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let z = Math.imul(n ^ (n >>> 15), n | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

export const STYLES = 8;
export const PLANES = 9;
export const CELL = 128;
const WIDTH = STYLES * CELL;

export function bakeCanopies() {
  const atlas = new Uint8Array(WIDTH * PLANES * CELL * 4);
  for (let style = 0; style < STYLES; style++) {
    const rand = noise(style + 42);
    const pine = style < STYLES / 2;
    const tilt = 0.11 * (rand() - 0.5);
    const bend = 0.11 * (rand() - 0.5);

    function paint(
      row: number,
      x: number,
      y: number,
      r: number,
      nx: number,
      nz: number,
      strength: number,
    ) {
      const px = (x + 0.5) * CELL - 0.5;
      const py = y * CELL - 0.5;
      const rad = Math.max(0.55, r * CELL);
      const top = Math.min(CELL - 3, Math.floor(py + rad));
      const right = Math.min(CELL - 3, Math.floor(px + rad));
      for (let j = Math.max(2, Math.ceil(py - rad)); j <= top; j++) {
        for (let i = Math.max(2, Math.ceil(px - rad)); i <= right; i++) {
          const ux = (i - px) / rad,
            uy = (j - py) / rad;
          const f = 1 - ux * ux - uy * uy;
          if (f <= 0) continue;
          const k = 4 * ((row * CELL + j) * WIDTH + style * CELL + i);
          const cover = Math.min(1, f * 2 + 0.3);
          const darken = strength > 0 ? (0.65 + 0.35 * Math.sqrt(f)) * strength : 0.02;
          if (atlas[k + 3]! >= cover * 242 && atlas[k + 2]! > darken * 255) continue;
          const xDir = row < 3 || row >= 6 ? ux : 0;
          const zDir = row >= 6 ? uy : row >= 3 ? ux : 0;
          atlas[k] = Math.floor((0.5 + 0.37 * nx + 0.117 * xDir) * 255);
          atlas[k + 1] = Math.floor((0.5 + 0.37 * nz + 0.117 * zDir) * 255);
          atlas[k + 2] = Math.min(255, Math.floor(darken * 255));
          atlas[k + 3] = Math.max(atlas[k + 3]!, Math.round(255 * cover));
        }
      }
    }

    function fleck(x: number, y: number, z: number, r: number, tone: number) {
      const dx = x + tilt * y * y,
        dz = z + bend * y * y;
      const len = Math.hypot(x, z, 0.067);
      const nx = x / len,
        nz = z / len;
      const ix = x < -0.116 ? 0 : x > 0.116 ? 2 : 1;
      const iz = z < -0.116 ? 0 : z > 0.116 ? 2 : 1;
      const level = y < 0.495 ? 6 : y < 0.745 ? 7 : 8;
      paint(iz, dx, y, r, nx, nz, tone);
      paint(3 + ix, dz, y, r, nx, nz, tone);
      if (tone > 0) paint(level, dx, dz + 0.5, r * 1.28, nx, nz, tone);
    }

    const skirt = (pine ? 0.13 : 0.18) + rand() * 0.135;
    for (let i = 0; i < 310; i++) {
      const y = 0.012 + 0.0028 * i;
      fleck(0, y, 0, 0.011 * (1 - y * 0.81), 0);
    }

    const count = pine ? 88 : 52;
    for (let i = 0; i < count; i++) {
      const level = i / count;
      const angle = (i + rand() * 0.17) * 2.399963;
      const turnX = Math.cos(angle),
        turnZ = Math.sin(angle);
      const height = skirt + level * ((pine ? 0.937 : 0.752) - skirt);
      const width = pine
        ? 0.424 * Math.pow(1 - level, 0.87)
        : 0.425 * (0.56 + 0.44 * Math.sin((level + 0.1) * Math.PI));
      const reach = width * (0.58 + rand() * 0.46);
      const rise = pine ? -0.006 + rand() * 0.03 - 0.056 * (1 - level) : 0.055 + rand() * 0.085;
      for (let j = 0; j < 51; j++) {
        const t = j / 50;
        const arm = t * reach;
        const y = height + t * rise - (pine ? 0.036 : 0.015) * Math.sin(t * Math.PI);
        fleck(turnX * arm, y, turnZ * arm, 0.004, 0);
        if (j < 12 || j % 5) continue;
        const wand = (1 - t * 0.57) * (0.04 + rand() * 0.085) * (pine ? 1 - 0.88 * level : 1);
        const twist = (rand() - 0.5) * 0.12 * (pine ? 1 - level : 1);
        const sprays = pine ? 15 : 29;
        for (let k = 0; k < sprays; k++) {
          const side = (rand() - 0.5) * wand * 2 + twist * (1 - t);
          const long = (rand() - 0.5) * wand;
          const dx = turnX * (arm + long) - turnZ * side;
          const dz = turnZ * (arm + long) + turnX * side;
          const dy = (rand() - 0.5) * (pine ? 0.036 : 0.129) + t * 0.023;
          const tone = 0.24 + 0.22 * t + 0.31 * level + 0.22 * rand() + dy * 1.7;
          fleck(dx, y + dy, dz, (pine ? 0.004 : 0.006) + 0.0089 * rand(), tone);
        }
      }
    }
  }
  const stride = WIDTH * CELL * 4;
  for (const layer of [1, 4, 7]) {
    for (let i = layer * stride; i < (layer + 1) * stride; i += 4) {
      for (const offset of [-stride, stride]) {
        const j = i + offset;
        if (atlas[j + 3]! > atlas[i + 3]!) {
          atlas[i] = atlas[j]!;
          atlas[i + 1] = atlas[j + 1]!;
          atlas[i + 2] = atlas[j + 2]!;
          atlas[i + 3] = atlas[j + 3]!;
        }
      }
    }
  }
  for (let i = 0; i < atlas.length; i += 4) {
    const alpha = atlas[i + 3]! / 255;
    atlas[i] = Math.round(atlas[i]! * alpha);
    atlas[i + 1] = Math.round(atlas[i + 1]! * alpha);
    atlas[i + 2] = Math.round(atlas[i + 2]! * alpha);
  }
  return atlas;
}
