import * as T from 'three/webgpu';
import { Parts, patch } from './furniture-parts';
import { imprintUV } from './mezzanine-press';
import { clubFloor as deck, loungeOffset } from './gallery-plan';
import {
  bronze,
  heart,
  joint,
  reveal,
  satin,
  type Point,
  type Shell,
  type Stock,
} from './shell-parts';
import { journal, parchment, rosewood, vessel } from './mezzanine-lounge-objects';

const cornice = 1.91;
const enamel: Stock = ['metal', 0x23443f, 0.44, 0.08];
const oak: Stock = ['wood', 0x965b35, 0.46, 0];
const lamp: Stock = ['light', 0xffd095, 0, 0, 1.37];
const stripX = 6.754;
const bindings = [
  0x743825, 0x8c5143, 0x635043, 0x395655, 0xc68f51, 0x334b63, 0x92513c, 0xc4b292, 0x566a5a,
  0x552e29,
];

function volume(
  b: Shell | Parts,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  angle: number,
  lightY: number,
  dye: number,
  edition: number,
) {
  const lampGap = lightY - y - (height * Math.cos(angle) + width * Math.sin(angle));
  const bounce = 1 + 0.004 / (0.008 + lampGap ** 2);
  const cover: Stock = ['metal', dye, 0.61, 0, bounce];
  const reach = 0.084 + 0.321 * height;
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  const p = (u: number, v: number, d: number): Point => [
    x + d,
    deck + y + u * width * sa + v * height * ca,
    z + u * width * ca - v * height * sa,
  ];
  if (b instanceof Parts) {
    const edges = [0, 0.135, 0.5, 0.865, 1];
    const profile = [0.005, 0.001, 0, 0.001, 0.005];
    const cloth = patch(4, 2, (u, v) => {
      const j = Math.round(u * 4);
      return p(edges[j]!, v, profile[j]!);
    });
    const uv = cloth.getAttribute('uv');
    const shades: number[] = [];
    const spill: number[] = [];
    for (let j = 0; j < uv.count; j++) {
      const cut = Math.round(uv.getX(j) * 4);
      const u = edges[cut]!,
        v = uv.getY(j);
      const gain = (0.57 + 0.43 * v) * (u === 0 || u === 1 ? 0.72 : 1) * bounce;
      shades.push(gain, gain, gain);
      const dx = x + profile[cut]! - stripX;
      const dy = Math.max(0, lightY + deck - cloth.getAttribute('position').getY(j));
      const r2 = dx * dx + dy * dy + 0.00074;
      spill.push((0.026 * dx * dy) / (r2 * Math.sqrt(r2)));
      const [s, t] = imprintUV(edition, u, v);
      uv.setXY(j, s, t);
    }
    cloth.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
    cloth.setAttribute('shelfLight', new T.Float32BufferAttribute(spill, 1));
    b.add('binding', dye, cloth, [0, 0, 0]);
    return;
  }
  b.face(cover, [p(0, 0, 0.005), p(0, 1, 0.005), p(0, 1, reach), p(0, 0, reach)], 0.8);
  b.face(cover, [p(1, 0, 0.005), p(1, 0, reach), p(1, 1, reach), p(1, 1, 0.005)], 0.87);
  b.face(parchment, [p(0, 1, 0), p(1, 1, 0), p(1, 1, reach), p(0, 1, reach)], 0.66 * bounce);
  if (angle > 0) b.face(parchment, [p(0, 0, 0), p(0, 0, reach), p(1, 0, reach), p(1, 0, 0)], 0.63);
}

function books(b: Shell | Parts, { z: center, span, sill: y, lightY, seed }: Row) {
  const start = center - span / 2,
    end = center + span / 2;
  let state = seed + 1;
  function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const dye = () => bindings[Math.floor(next() * bindings.length)]!;
  const issued = new Set<number>();
  function take(edition: number) {
    while (issued.has(edition) && issued.size < 24) edition = (edition + 5) % 24;
    issued.add(edition);
    return edition;
  }
  const lean = seed % 3 === 1;
  const stacked = seed % 4 === 0 || seed % 5 === 3;
  const vase = seed === 51;
  const reserve = lean ? 0.113 : stacked ? 0.27 : vase ? 0.208 : 0;
  const room = end - start - reserve - 0.031;
  const count = Math.floor((room - 0.018 - 0.059 * next()) / (0.044 + 0.011 * next()));
  const width = (room - 0.028 - 0.092 * next()) / count;
  let z = start + 0.013;
  for (let j = 0; j < count;) {
    const series = Math.min(count - j, 1 + Math.floor(next() ** 2 * 4));
    const h = 0.193 + 0.088 * next();
    const pigment = dye(),
      binding = Math.floor(next() * 6);
    for (let k = 0; k < series; k++) {
      const last = lean && j === count - 1;
      volume(
        b,
        6.772 + next() * 0.032,
        y,
        z,
        width - 0.0013,
        last ? 0.28 : h,
        0,
        lightY,
        pigment,
        take(binding * 4 + ((j + seed + 24) % 4)),
      );
      z += width;
      j++;
    }
  }
  if (lean)
    volume(
      b,
      6.783,
      y,
      z - 0.0013 + 0.233 * Math.sin(0.36),
      0.041,
      0.233,
      0.36,
      lightY,
      dye(),
      take((seed + 19) % 24),
    );
  else if (stacked) {
    for (let i = 0; i < 3 + (seed % 3); i++) {
      const h = 0.034 + 0.018 * next();
      volume(
        b,
        6.766 + next() * 0.035,
        y,
        end - 0.017 - 0.016 * next(),
        h,
        0.226 + 0.025 * next(),
        Math.PI / 2,
        lightY,
        dye(),
        take((i * 5 + seed + 24) % 24),
      );
      y += h;
    }
  } else if (vase && !(b instanceof Parts)) vessel(b, 6.837, y, end - 0.126);
}

function storage(b: Shell, z: number, span: number, high: number, desk: boolean) {
  const top = deck + high;
  b.block(joint, [6.863, deck + 0.044, z], [0.368, 0.088, span - 0.09]);
  b.block(rosewood, [6.818, deck + high / 2 + 0.023, z], [0.461, high - 0.13, span]);
  b.block(heart, [6.807, top - 0.029, z], [0.486, 0.058, span + 0.024], 0.009);
  b.block(bronze, [6.563, top - 0.042, z], [0.006, 0.007, span + 0.019]);
  const count = desk ? 4 : 6;
  const cell = span / count;
  for (let j = 0; j < count; j++) {
    const q = z + cell * (j + 0.5 - count / 2);
    const h = high - 0.176;
    b.block(
      heart,
      [6.581, deck + 0.102 + h / 2, q],
      [0.027, h, cell - 0.008],
      0,
      0.9 + 0.11 * Math.cos(j * 4),
    );
    b.block(rosewood, [6.567, deck + 0.102 + h / 2, q], [0.007, h - 0.089, cell - 0.098], 0, 0.79);
    b.block(oak, [6.562, deck + 0.102 + h / 2, q], [0.012, h - 0.108, cell - 0.118], 0, 0.89);
    const handle = q + (j % 2 === 0 ? 0.5 : -0.5) * (cell - 0.142);
    b.block(reveal, [6.551, top - 0.191, handle], [0.012, 0.064, 0.041]);
    b.rod(satin, [6.53, top - 0.19, handle], [6.551, top - 0.19, handle], 0.012, 6);
  }
}

type Row = {
  z: number;
  span: number;
  first: boolean;
  sill: number;
  lightY: number;
  seed: number;
};
function bookcase(z: number, span: number, desk = false) {
  const high = desk ? 0.836 : 0.597;
  const gap = desk ? 0.504 : span / 6;
  const wide = gap * 2 - 0.052;
  const rows: Row[] = [];
  const bay = (center: number, width: number, start: number, count: number, offset: number) => {
    const pitch = (cornice - start) / count;
    for (let i = 0; i < count; i++) {
      const sill = start + i * pitch;
      const lightY = sill + pitch - (i === count - 1 ? 0 : 0.026) - 0.004;
      rows.push({ z: center, span: width, first: i === 0, sill, lightY, seed: offset + i });
    }
  };
  for (const side of [-1, 1]) {
    const outer = span / 2 - 0.064;
    const width = outer - gap - 0.026;
    bay(z + side * (outer - width / 2), width, high, desk ? 3 : 4, (desk ? 52 : 5) + side * 9);
  }
  if (desk) bay(z, wide, high + 0.418, 2, 50);
  else bay(z, wide, high, 4, 20);
  return { z, span, high, desk, gap, wide, rows };
}
const cases = [bookcase(-5.025, 2.827), bookcase(1.763, 3.26, true)];

export function library(b: Shell) {
  for (const rack of cases) {
    casework(b, rack);
    for (const row of rack.rows) {
      const { sill, lightY, z, span, first } = row;
      const y = deck + sill;
      if (!first) {
        b.block(heart, [6.877, y - 0.013, z], [0.302, 0.026, span]);
        b.block(oak, [6.716, y - 0.019, z], [0.031, 0.038, span], 0, 1.16);
      }
      b.block(bronze, [6.751, deck + lightY + 0.002, z], [0.027, 0.005, span - 0.08]);
      b.block(lamp, [stripX, deck + lightY, z], [0.015, 0.004, span - 0.096]);
      b.rod(bronze, [6.731, y + 0.052, z - span / 2], [6.731, y + 0.052, z + span / 2], 0.0055, 6);
      books(b, row);
    }
  }
}

export function letteredSpines(k: Parts) {
  k.place(loungeOffset, 0, 0, (local) => {
    for (const rack of cases) for (const row of rack.rows) books(local, row);
  });
}

export function deskJournal(k: Parts) {
  for (const { desk, high, z } of cases) {
    if (desk) journal(k, 6.823 + loungeOffset, high + 0.006, z - 0.069, -0.098, true);
  }
}

function casework(b: Shell, { z, span, high, desk, gap, wide }: ReturnType<typeof bookcase>) {
  const height = cornice - high;
  const mid = deck + high + height * 0.5;
  storage(b, z, span, high, desk);
  b.block(rosewood, [7.03, mid, z], [0.04, height, span], 0, 0.56);
  for (const side of [-1, 1]) {
    for (const stop of [gap, span / 2 - 0.038]) {
      const a = z + side * stop;
      b.block(rosewood, [6.857, mid, a], [0.311, height, 0.052]);
      b.block(oak, [6.695, mid, a], [0.037, height, 0.069], 0, 1.04);
      b.block(bronze, [6.674, mid, a], [0.006, height, 0.006]);
    }
  }
  if (desk) {
    b.block(heart, [6.869, deck + high + 0.403, z], [0.318, 0.03, wide]);
    b.block(lamp, [6.747, deck + high + 0.385, z], [0.021, 0.006, wide - 0.086]);
    b.block(enamel, [6.825, deck + high + 0.003, z], [0.409, 0.006, 0.806], 0.003);
    journal(b, 6.823, high + 0.006, z - 0.069, -0.098);
    vessel(b, 6.894, high + 0.006, z + 0.285);
  }
  b.block(rosewood, [6.844, deck + cornice + 0.014, z], [0.403, 0.028, span + 0.014]);
  b.block(heart, [6.855, deck + cornice + 0.056, z], [0.383, 0.056, span + 0.032]);
  b.block(rosewood, [6.831, deck + cornice + 0.102, z], [0.438, 0.036, span + 0.065]);
  b.block(bronze, [6.63, deck + cornice + 0.083, z], [0.035, 0.009, span + 0.058]);
}
