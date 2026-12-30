import * as T from 'three/webgpu';
import { bronze, cove, enamel, pane, satin, seal, seat } from './board-lift-finish';
import type { Parts, Stock } from './shaft-parts';

const quarter = Math.PI / 2;
export const stroke = 0.588;

export function arch(
  p: Parts,
  paint: Stock,
  width: number,
  r: number,
  thickness: number,
  z: number,
  depth: number,
  heel: number,
  x = 0,
) {
  const a = width - r;
  const shape = new T.Shape();
  shape.moveTo(-width, 0.004);
  shape.lineTo(-width, heel);
  shape.absarc(-a, heel, r, Math.PI, quarter, true);
  shape.lineTo(a, heel + r);
  shape.absarc(a, heel, r, quarter, 0, true);
  shape.lineTo(width, 0.004);
  shape.lineTo(width + thickness, 0.004);
  shape.lineTo(width + thickness, heel);
  shape.absarc(a, heel, r + thickness, 0, quarter, false);
  shape.lineTo(-a, heel + r + thickness);
  shape.absarc(-a, heel, r + thickness, quarter, Math.PI, false);
  shape.lineTo(-width - thickness, 0.004);
  const g = new T.ExtrudeGeometry(shape, {
    depth: depth - 0.006,
    curveSegments: 8,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 2,
  });
  p.add(paint, g.translate(x, 0, z + 0.003));
}

function glass(p: Parts, min: number, max: number, z: number, low: number, high: number) {
  const w = max - min,
    h = high - low;
  const sheet = new T.PlaneGeometry(w, h, 2, 2);
  const uv = sheet.getAttribute('uv');
  const position = sheet.getAttribute('position');
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i),
      y = uv.getY(i);
    position.setXYZ(i, min + x * w, low + y * h, z);
    uv.setXY(i, w * Math.min(x, 1 - x), h * Math.min(y, 1 - y));
  }
  p.add(pane, sheet);
}

export function leaf(p: Parts, s: number, z: number) {
  const x = 0.301 * s;
  glass(p, Math.min(0, x * 2), Math.max(0, x * 2), z, 0.052, 2.428);
  p.block(seal, [s * 0.589, 1.227, z], [0.025, 2.416, 0.026], 0.003);
  p.block(satin, [s * 0.594, 1.227, z], [0.019, 2.414, 0.031], 0.005);
  for (const y of [0.035, 2.437]) {
    p.block(bronze, [x, y, z], [0.597, 0.054, 0.031], 0.005);
    p.block(seal, [x, y < 1 ? 0.064 : 2.408, z], [0.597, 0.008, 0.022]);
  }
}

function button(p: Parts, x: number, y: number, z: number, face: number, direction: number) {
  const axis = (d: number): [number, number, number] => [x, y, z + face * d];
  p.pin(seal, axis(0), axis(0.004), 0.039, 32);
  p.pin(satin, axis(0.004), axis(0.009), 0.037, 40, 0.036);
  p.pin(bronze, axis(0.009), axis(0.011), 0.036, 40, 0.032);
  p.pin(seal, axis(0.011), axis(0.012), 0.029, 36);
  p.pin(satin, axis(0.012), axis(0.015), 0.026, 36, 0.025);
  p.pin(enamel, axis(0.015), axis(0.017), 0.024, 36, 0.023);
  for (const s of [-1, 1]) {
    const bar = new T.BoxGeometry(0.019, 0.0032, 0.0015);
    p.add(seal, bar.rotateZ(-s * direction * 0.665).translate(x + s * 0.007, y, z + face * 0.0173));
  }
}

function controls(p: Parts, inside: boolean, upper: boolean) {
  const x = (inside ? 1 : -1) * 0.661,
    s = inside ? 1 : -1;
  const z = inside ? 7.846 : 7.6265;
  p.block(seal, [x, 1.113, z], [0.109, 0.32, 0.011], 0.005);
  p.block(bronze, [x, 1.113, z + s * 0.005], [0.098, 0.305, 0.004], 0.002);
  for (const side of [-1, 1])
    for (const h of [0.972, 1.254]) {
      const point = (depth: number): T.Vector3Tuple => [x + side * 0.037, h, z + depth * s];
      p.pin(seat, point(0.006), point(0.0073), 0.0044, 12);
      p.pin(satin, point(0.0073), point(0.0084), 0.00395, 12, 0.0036);
      p.pin(seal, point(0.0083), point(0.0087), 0.0016, 6);
    }
  if (inside) {
    button(p, x, 1.154, z + s * 0.007, s, 1);
    button(p, x, 1.05, z + s * 0.007, s, -1);
    p.block(seat, [x, 1.225, z + 0.007], [0.077, 0.017, 0.005], 0.002);
    for (let i = 0; i <= 10; i++) {
      p.block(
        satin,
        [x - 0.032 + 0.0064 * i, 1.239, z + 0.007],
        [0.0016, i % 5 === 0 ? 0.009 : 0.004, 0.003],
      );
    }
  } else {
    button(p, x, 1.09, z + s * 0.007, s, upper ? -1 : 1);
    p.block(seat, [x, 1.225, z + s * 0.007], [0.069, 0.015, 0.004], 0.002);
    p.block(cove, [x, 1.225, z + s * 0.009], [0.056, 0.005, 0.002]);
  }
}

export function portal(p: Parts, inside: boolean, upper = false, glazing = p) {
  const face = inside ? 7.8 : 7.626;
  const track = inside ? 7.759 : 7.673;
  const z = inside ? face + 0.023 : face + 0.011;
  arch(p, seat, 0.599, 0.166, 0.02, face + 0.003, 0.021, 2.211);
  arch(p, enamel, 0.625, 0.192, 0.092, face, inside ? 0.045 : 0.026, 2.211);
  arch(p, satin, 0.722, 0.289, 0.014, face + 0.003, 0.021, 2.211);
  for (const s of [-1, 1]) {
    glass(glazing, s > 0 ? 0.726 : -1.204, s > 0 ? 1.204 : -0.726, z, 0.067, 2.413);
    p.block(seat, [s * 0.966, 0.041, z], [0.475, 0.076, 0.028], 0.005);
    p.block(bronze, [s * 0.966, 0.075, z], [0.475, 0.013, 0.039], 0.003);
    p.block(seat, [s * 1.211, 1.229, z], [0.043, 2.448, 0.03], 0.006);
    if (inside) {
      p.block(enamel, [s * 1.168, 1.23, 7.871], [0.094, 2.457, 0.114], 0.022);
      p.block(seal, [s * 1.166, 1.233, 7.919], [0.041, 2.436, 0.038], 0.006);
      p.block(bronze, [s * 1.063, 0.935, 7.847], [0.067, 0.075, 0.037], 0.009);
      p.pin(seat, [s * 1.063, 0.935, 7.847], [s * 1.063, 0.935, 7.879], 0.032, 20);
    } else {
      p.block(enamel, [s * 1.249, 1.245, 7.652], [0.099, 2.488, 0.089], 0.018);
      p.block(bronze, [s * 1.247, 1.245, 7.61], [0.027, 2.46, 0.012], 0.005);
    }
  }
  p.block(seat, [0, 2.451, track], [2.43, 0.092, 0.048], 0.009);
  p.block(enamel, [0, 2.469, z], [2.442, 0.115, 0.031], 0.012);
  p.block(bronze, [0, 2.409, z], [2.429, 0.012, 0.022], 0.002);
  if (!inside) {
    p.block(enamel, [0, 2.53, 7.656], [2.581, 0.095, 0.091], 0.03);
    p.block(seat, [0, -0.043, 7.655], [2.571, 0.086, 0.11], 0.009);
  }
  p.block(bronze, [0, 0.0015, track], [inside ? 2.373 : 2.48, 0.004, 0.073]);
  p.block(seal, [0, 0.0036, track], [2.361, 0.001, 0.013]);
  controls(p, inside, upper);
}
