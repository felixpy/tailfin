import * as T from 'three/webgpu';
import {
  axis,
  bed,
  ceramic,
  shoulder,
  bore,
  titanium,
  lip,
  guide,
  lampSeats,
  ruleAngle,
  porcelain,
  ledge,
  pitch,
  polar,
  rubber,
  shell,
  slate,
  steel,
  surface,
  type Parts,
  type Stock,
} from './shaft-parts';

import { ports } from './shaft-port';

const enamel: Stock = ['alloy', 0x143746, 0.31, 0.08];
const ruler: Stock = ['print', 0xffffff, 0.34, 0];

function footing(b: Parts) {
  const outline = new T.Shape();
  outline.moveTo(-3.8, -7.5).lineTo(-3.8, 7.5).lineTo(3.8, 7.5).lineTo(3.8, -7.5).closePath();
  const hole = new T.Path();
  hole.absarc(0, 0, 3.53, 0, Math.PI * 2, false);
  outline.holes.push(hole);
  b.add(ceramic, new T.ShapeGeometry(outline, 72).rotateX(-Math.PI / 2).translate(0, ledge, axis));
  b.arc(steel, [
    [3.57, ledge - 0.012],
    [3.544, ledge + 0.002],
    [3.508, ledge + 0.002],
    [3.5, ledge - 0.007],
    [3.5, ledge - 0.154],
  ]);
  b.arc(enamel, [
    [3.72, ledge + 0.002],
    [3.6, ledge + 0.002],
  ]);
  b.arc(lip, [
    [3.696, ledge + 0.003],
    [3.662, ledge + 0.003],
  ]);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    b.panel(shell, a, 3.673, ledge + 0.004, [0.026, 0.001, 0.088]);
    b.pin(slate, polar(a, 3.528, ledge + 0.002), polar(a, 3.528, ledge + 0.005), 0.009, 8);
  }
}

function bottom(b: Parts) {
  b.pin(porcelain, [0, bed - 0.448, axis], [0, bed, axis], 9.3, 240);
  b.arc(
    rubber,
    [
      [9, bed + 0.002],
      [8.5, bed + 0.002],
    ],
    216,
  );
  b.arc(
    lip,
    [
      [8.53, bed + 0.004],
      [8.47, bed + 0.004],
    ],
    216,
  );
  for (const sign of [-1, 1]) {
    const x = 3.68 * sign;
    b.block(rubber, [x, bed + 0.001, axis], [0.27, 0.002, 1.87]);
    for (let i = 0; i < 51; i++)
      b.block(lip, [x, bed + 0.004, axis + (i - 25) * 0.036], [0.255, 0.004, 0.022]);
  }
}

function scale(b: Parts, a: number) {
  const section = (top: number, low: number, r0: number, r1: number, col: number) => {
    const length = Math.hypot(top - low, r1 - r0);
    const g = new T.PlaneGeometry(0.42, length);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const y = uv.getY(i) > 0 ? top : low;
      uv.setXY(i, (col + uv.getX(i)) * 0.5, (17 + 16 * col + y - surface) / 16);
    }
    const slope = Math.atan2(r1 - r0, top - low);
    const center = (r0 + r1) * 0.5;
    const mid = (top + low) * 0.5;
    b.add(
      titanium,
      new T.BoxGeometry(0.443, length, 0.089)
        .rotateX(slope)
        .rotateY(-a)
        .translate(...polar(a, center + 0.047 * Math.cos(slope), mid + 0.047 * Math.sin(slope))),
    );
    g.rotateX(slope)
      .rotateY(-a)
      .translate(...polar(a, (r0 + r1) * 0.5, (top + low) * 0.5));
    b.add(ruler, g);
  };
  section(ledge, -2, 3.412, 3.412, 0);
  section(-2, shoulder, 3.412, 8.931, 0);
  section(shoulder, surface - 17, 8.931, 8.931, 0);
  section(surface - 17, bed, 8.931, 8.931, 1);
}

function throat(b: Parts) {
  b.arc(titanium, [
    [3.5, ledge - 0.11],
    [3.5, -2],
  ]);
  b.arc(
    porcelain,
    [
      [3.5, -2],
      [bore + 0.011, shoulder - 0.012],
    ],
    288,
  );
  b.arc(rubber, [
    [3.492, ledge - 0.063],
    [3.435, ledge - 0.091],
    [3.435, ledge - 0.253],
    [3.495, ledge - 0.294],
  ]);
  b.arc(lip, [
    [3.465, ledge - 0.086],
    [3.429, ledge - 0.106],
    [3.429, ledge - 0.227],
    [3.467, ledge - 0.257],
  ]);
  b.arc(titanium, [
    [3.506, -1.971],
    [3.496, -1.984],
    [3.496, -2.009],
    [3.558, -2.078],
    [3.594, -2.09],
  ]);
}

function collar(b: Parts, i: number) {
  const y = shoulder - pitch * i + (i === 0 ? -0.097 : i === 5 ? 0.097 : 0);
  b.arc(
    rubber,
    [
      [9.017, y + 0.071],
      [8.976, y + 0.065],
      [8.976, y - 0.065],
      [9.017, y - 0.071],
    ],
    288,
  );
  b.arc(
    titanium,
    [
      [8.986, y + 0.058],
      [8.957, y + 0.049],
      [8.951, y + 0.034],
      [8.951, y - 0.034],
      [8.957, y - 0.049],
      [8.986, y - 0.058],
    ],
    288,
  );
  b.arc(
    slate,
    [
      [9.001, y - 0.114],
      [9.287, y - 0.114],
      [9.3, y - 0.079],
      [9.3, y + 0.079],
      [9.287, y + 0.114],
      [9.001, y + 0.114],
    ],
    288,
  );
  for (const [a, ring] of lampSeats) {
    if (ring !== i) continue;
    b.panel(rubber, a, 8.953, y, [0.347, 0.078, 0.023], 0.008);
    b.panel(slate, a, 8.945, y, [0.311, 0.061, 0.02], 0.007);
    b.panel(guide, a, 8.934, y - 0.005, [0.26, 0.016, 0.008], 0.004);
    b.panel(titanium, a, 8.932, y + 0.013, [0.305, 0.017, 0.022], 0.005);
  }
}

export function pressureWell(b: Parts) {
  footing(b);
  throat(b);
  ports(b);
  bottom(b);
  scale(b, ruleAngle);
  for (let j = 0; j <= 5; j++) collar(b, j);
}
