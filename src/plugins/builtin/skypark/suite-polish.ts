import { mix, positionLocal, vec2 } from 'three/tsl';
import type { ShipId } from './spec';
import {
  breakfastTable,
  windowCase,
  chartStack,
  chairBase,
  scopeBase,
  writingHeight,
} from './suite-plan';

type Page = CanvasRenderingContext2D;
type Patch = readonly [u: number, v: number, width: number, height: number];
const areas: Record<ShipId, readonly [Patch, Patch]> = {
  'sky-gate': [
    [1.756, 0.237, 1.088, 0.816],
    [0.189, 2.683, 0.836, 0.627],
  ],
  corona: [
    [0.577, 2.504, 1.384, 1.038],
    [breakfastTable.x + 0.063, breakfastTable.z + 0.117, 0.562, 0.422],
  ],
  nadir: [
    [scopeBase.x, scopeBase.z, 1.256, 1.176],
    [windowCase.centre, 0.49, 1.04, 0.78],
  ],
};
export const atlasWidth = 2304;
const column = 1792;
const row = 384;
const width = atlasWidth - column;
const polish = '#ff0000';
const scuff = '#00ff00';
const tea = '#0000ff';

function rub(
  c: Page,
  channel: string,
  strength: number,
  x: number,
  z: number,
  w: number,
  h: number,
  angle = 0,
) {
  c.save();
  c.translate(x, z);
  c.rotate(angle);
  c.scale(w, h);
  const stain = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  stain.addColorStop(0, channel);
  stain.addColorStop(0.45, channel + '8c');
  stain.addColorStop(1, channel + '00');
  c.fillStyle = stain;
  c.globalAlpha = strength;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function arc(
  c: Page,
  channel: string,
  strength: number,
  x: number,
  z: number,
  radius: number,
  from: number,
  span: number,
  size: number,
) {
  c.globalAlpha = strength;
  c.strokeStyle = channel;
  c.lineWidth = size;
  c.beginPath();
  c.arc(x, z, radius, from, from + span);
  c.stroke();
}

function breakfast(c: Page) {
  c.translate(breakfastTable.x, breakfastTable.z);
  const x = 0.069,
    z = 0.221;
  rub(c, polish, 0.46, x, z, 0.067, 0.064);
  arc(c, tea, 0.28, x, z, 0.051, 1.21, 2.24, 0.0034);
  arc(c, tea, 0.38, x, z, 0.052, 3.95, 0.637, 0.0013);
  for (let i = 0; i < 18; i++) {
    const a = i * 1.937;
    arc(
      c,
      tea,
      0.29,
      x,
      z,
      0.0515 + 0.0009 * Math.sin(17 * a),
      0.932 + 2.725 * Math.abs(Math.sin(a)),
      0.18 + 0.126 * Math.sin(8 * a),
      0.0018 + 0.00076 * Math.sin(3 * a),
    );
  }
  rub(c, tea, 0.73, x - 0.043, z + 0.027, 0.0055, 0.0033, 0.97);
  rub(c, tea, 0.51, x - 0.05, z + 0.033, 0.0026, 0.0024);
  rub(c, polish, 0.34, 0.081, 0.05, 0.161, 0.054, -0.22);
  arc(c, scuff, 0.47, 0.074, -0.043, 0.069, 0.61, 1.92, 0.0012);
}

function threshold(c: Page) {
  for (const offset of [-0.168, 0.168]) {
    const r = 0.818 + offset;
    for (let i = 0; i < 13; i++) {
      const a = 3.34 + 0.093 * i;
      const distance = r + 0.009 * Math.sin(7 * a + 5 * offset);
      const x = 1.004 + distance * Math.cos(a);
      const z = 3.076 + distance * Math.sin(a);
      const tangent = a + Math.PI / 2;
      const pressure = 0.519 + 0.147 * Math.cos(8 * a + 4 * offset);
      rub(c, polish, pressure, x, z, 0.129, 0.023, tangent);
      if (i === 4 || (i === 10 && offset > 0)) {
        rub(c, scuff, 0.443, x, z, 0.098, 0.0046, tangent);
        rub(c, scuff, 0.336, x - 0.008, z + 0.004, 0.045, 0.0068, tangent - 0.034);
      }
    }
  }
}

function writing(c: Page) {
  rub(c, polish, 0.697, 0.301, 2.503, 0.196, 0.084, -0.427);
  rub(c, polish, 0.448, 0.344, 2.466, 0.236, 0.027, -0.052);
  rub(c, polish, 0.497, -0.025, 2.514, 0.138, 0.103, 0.729);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.51;
    arc(
      c,
      scuff,
      0.37,
      0.338 + 0.017 * Math.sin(a * 16),
      2.271,
      0.254 + 0.041 * Math.cos(a),
      1.874 + 0.278 * Math.sin(a * 7),
      0.118,
      0.00131,
    );
  }
  arc(c, scuff, 0.628, -0.423, 2.699, 0.537, -0.24, 0.183, 0.00142);
  arc(c, scuff, 0.437, -0.423, 2.699, 0.541, -0.194, 0.145, 0.00169);
}

function chair(c: Page) {
  const { x, z } = chairBase;
  for (let i = 0; i < 9; i++) {
    const a = 2.28 + 0.19 * i;
    rub(
      c,
      polish,
      0.282,
      x + 0.36 * Math.cos(a) - 0.063,
      z + 0.348 * Math.sin(a),
      0.153,
      0.076,
      -0.16,
    );
    arc(
      c,
      scuff,
      0.417,
      x - 0.139 - 0.011 * Math.sin(i),
      z + 0.021,
      0.298 + 0.012 * Math.cos(6.7 * i),
      a,
      0.143,
      0.0023,
    );
  }
  arc(c, scuff, 0.659, x - 0.168, z + 0.026, 0.29, 2.826, 0.583, 0.0028);
  arc(c, scuff, 0.514, x - 0.171, z + 0.025, 0.297, 2.887, 0.218, 0.00165);
  arc(c, scuff, 0.436, x - 0.091, z + 0.014, 0.306, 3.378, 0.558, 0.0032);
}

function pulls(c: Page) {
  for (const side of [-1, 1]) {
    const u = windowCase.centre + side * chartStack.offset;
    for (const i of [1, 2, 3, 4, 5]) {
      const v = chartStack.first + chartStack.pitch * i;
      const use = (side === 1 ? 0.946 : 0.584) * (i === 3 ? 1 : i === 5 ? 0.82 : 0.61);
      rub(c, polish, use, u + 0.023 * Math.sin(i * 9), v - 0.01, 0.119, 0.045, side * 0.066);
      rub(c, polish, use * 0.51, u + side * 0.021, v - 0.027, 0.078, 0.014, 0.031 * i);
      const thumb = u + side * 0.028 * Math.cos(2.47 * i);
      rub(c, scuff, use * 0.422, thumb, v + 0.016, 0.076, 0.032, -0.093 * side);
      rub(c, scuff, use * 0.189, thumb + 0.054, v + 0.019, 0.041, 0.024, -0.096);
      for (let j = 0; j < 4; j++) {
        const d = 0.008 * Math.sin(i * 54 + j * 4);
        arc(
          c,
          scuff,
          use * 0.954,
          u - 0.027 + j * 0.016 + d,
          v - 0.009 + d,
          0.021,
          4.24 + d * 39,
          0.523,
          0.00257,
        );
      }
    }
  }
}

function tripod(c: Page) {
  for (let i = 0; i < 3; i++) {
    const a = scopeBase.yaw + (2 * Math.PI * i) / 3;
    const x = scopeBase.x + Math.sin(a) * scopeBase.radius,
      z = scopeBase.z + Math.cos(a) * scopeBase.radius;
    rub(c, polish, 0.776, x - 0.047, z + 0.029, 0.117, 0.066, -0.545);
    arc(c, polish, 0.406, x - 0.081, z + 0.053, 0.046, 1.029 + i * 0.73, 1.684, 0.0086);
    arc(c, scuff, 0.442, x - 0.081, z + 0.053, 0.049, 1.441 + i * 0.73, 0.85, 0.0027);
    arc(c, scuff, 0.36, x - 0.081, z + 0.053, 0.045, 1.117 + i * 0.73, 0.485, 0.0021);
  }
}

export function polishMasks(c: Page, id: ShipId) {
  const [floor, work] = areas[id];
  const floorPaint = id === 'corona' ? threshold : id === 'nadir' ? tripod : chair;
  const workPaint = id === 'corona' ? breakfast : id === 'nadir' ? pulls : writing;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  function patch([x, z, w, h]: Patch, offset: number, draw: (p: Page) => void) {
    c.save();
    c.translate(column, offset);
    c.beginPath();
    c.rect(8, 8, width - 16, row - 16);
    c.clip();
    c.scale(width / w, row / h);
    c.translate(w / 2 - x, h / 2 - z);
    draw(c);
    c.restore();
  }
  patch(floor, 0, floorPaint);
  patch(work, row, workPaint);
  c.restore();
}

export function polishUV(id: ShipId) {
  const [floor, work] = areas[id];
  const p = positionLocal;
  const upper = p.y.smoothstep(0.04, 0.095);
  const surface = id === 'nadir' ? p.zy : id === 'sky-gate' ? p.zx : p.xz;
  const center = mix(vec2(floor[0], floor[1]), vec2(work[0], work[1]), upper);
  const size = mix(vec2(floor[2], floor[3]), vec2(work[2], work[3]), upper);
  const uv = mix(p.xz, surface, upper).sub(center).div(size).add(0.5).clamp(0.015, 0.985);
  const level =
    id === 'nadir'
      ? p.x.sub(chartStack.front)
      : p.y.sub(id === 'corona' ? breakfastTable.top : writingHeight);
  const edge = uv.sub(0.5).abs();
  const coverage = edge.x.max(edge.y).smoothstep(0.436, 0.477).oneMinus();
  let amount = mix(p.y.abs(), level.abs(), upper)
    .smoothstep(0.00028, 0.0018)
    .oneMinus()
    .mul(coverage);
  if (id === 'nadir') {
    const rail = level.sub(0.037).abs().smoothstep(0.0106, 0.018).oneMinus();
    amount = amount.max(upper.mul(coverage).mul(rail));
  }
  return { at: uv.mul(vec2(width, row)).add(vec2(column, upper.mul(row))), amount };
}
