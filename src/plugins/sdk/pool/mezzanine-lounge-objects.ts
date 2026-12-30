import * as T from 'three/webgpu';
import { Parts, patch } from './furniture-parts';
import { peaceLily, soilBed } from './furniture-planters';
import { clubFloor as deck } from './gallery-plan';
import { bronze, joint, type Point, type Shell, type Stock } from './shell-parts';

export const rosewood: Stock = ['wood', 0x633622, 0.42, 0];
export const parchment: Stock = ['stone', 0xf0d9ab, 0.81, 0];
const celadon: Stock = ['metal', 0x588080, 0.24, 0];

export function turn(
  b: Shell,
  x: number,
  y: number,
  z: number,
  section: readonly (readonly [radius: number, rise: number, finish: Stock])[],
  steps = 20,
) {
  const radius = Math.max(...section.map(([r]) => r));
  for (let i = 1; i < section.length;) {
    const start = i - 1,
      stock = section[i]![2];
    while (i < section.length && section[i]![2] === stock) i++;
    const path = section.slice(start, i).map(([r, h]) => new T.Vector2(r, h));
    const rounded = new T.LatheGeometry(path, steps);
    const length = path.reduce((l, p, j) => l + (j === 0 ? 0 : p.distanceTo(path[j - 1]!)), 0);
    b.append(stock, rounded.translate(x, deck + y, z), radius * 2 * Math.PI, length);
  }
}

export function journal(
  b: Shell | Parts,
  x: number,
  y: number,
  z: number,
  angle: number,
  desk = false,
) {
  const leather: Stock = ['metal', 0x62332a, 0.52, 0];
  const ribbon: Stock = ['metal', 0xab3f25, 0.72, 0];
  const point = (u: number, v: number, h: number): Point => [
    x + u * Math.cos(angle) - v * Math.sin(angle),
    deck + y + h,
    z + v * Math.cos(angle) + u * Math.sin(angle),
  ];
  const divisions = 18;
  const back = 0.0046;
  if (!(b instanceof Parts)) {
    for (const s of [-1, 1]) {
      const u = 0.1 * s,
        v = 0.133 * s;
      b.face(leather, [
        point(-0.1, -0.133, s < 0 ? 0 : back),
        point(-u, v, s < 0 ? 0 : back),
        point(0.1, 0.133, s < 0 ? 0 : back),
        point(u, -v, s < 0 ? 0 : back),
      ]);
      b.face(
        leather,
        [point(u, v, back), point(u, v, 0), point(u, -v, 0), point(u, -v, back)],
        0.85,
      );
      b.face(
        leather,
        [point(-u, v, back), point(-u, v, 0), point(u, v, 0), point(u, v, back)],
        0.81,
      );
    }
    for (const [l, r] of [
      [-1, 0],
      [0, 1],
    ] as const) {
      const tail = (m: number) => point(-0.121 - 0.004 * Math.abs(m), 0.0039 * m - 0.002, 0.00043);
      b.face(ribbon, [
        tail(l),
        tail(r),
        point(-0.105, 0.0039 * r, 0.004),
        point(-0.105, 0.0039 * l, 0.004),
      ]);
      b.face(ribbon, [
        point(-0.105, 0.0039 * l, 0.004),
        point(-0.105, 0.0039 * r, 0.004),
        point(-0.0957, 0.0039 * r, 0.0095),
        point(-0.0957, 0.0039 * l, 0.0095),
      ]);
    }
    return;
  }
  for (const s of [-1, 1]) {
    const thickness = s < 0 ? 0.011 : 0.021;
    const fold = (t: number) =>
      0.011 +
      0.002 * t +
      (thickness - 0.005) * (1 - Math.exp(-t * 16)) +
      0.006 * Math.sin(t * Math.PI);
    const paper = (page: T.BufferGeometry, edge = false) => {
      const uv = page.getAttribute('uv');
      const shades: number[] = [],
        press: number[] = [];
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i),
          v = uv.getY(i);
        const t = s < 0 ? 1 - u : u;
        const shade = edge ? 0.68 + 0.19 * v : 1 - 0.51 * Math.exp(-20 * t) - 0.061 * t;
        shades.push(shade, shade, shade);
        if (edge) uv.setXY(i, 0.02 + 0.96 * u, 1 - (6 + 44 * (1 - v)) / 512);
        else uv.setXY(i, (s < 0 ? u : 1 + u) * 0.5, 0.125 + v * 0.75);
        const spill = edge ? 0.043 : 0.169 - 0.059 * v;
        press.push(desk ? -2 - spill : -1);
      }
      page.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
      page.setAttribute('shelfLight', new T.Float32BufferAttribute(press, 1));
      b.add('binding', 0xf5e6c8, page, [0, 0, 0]);
    };
    paper(
      patch(divisions, 1, (u, v) => {
        const t = s < 0 ? 1 - u : u;
        return point(0.192 * (v - 0.5), 0.128 * t * s, fold(t));
      }),
    );
    for (const m of [-1, 1]) {
      paper(
        patch(divisions, 1, (u, v) => {
          const t = m * s > 0 ? 1 - u : u;
          return point(0.096 * m, 0.128 * t * s, back + (fold(t) - back) * v);
        }),
        true,
      );
    }
    paper(
      patch(1, 1, (u, v) => point(0.192 * (u - 0.5) * s, 0.128 * s, back + (fold(1) - back) * v)),
      true,
    );
  }
}

export function vessel(b: Shell, x: number, y: number, z: number) {
  turn(
    b,
    x,
    y,
    z,
    [
      [0.041, 0, bronze],
      [0.043, 0.009, bronze],
      [0.077, 0.05, celadon],
      [0.083, 0.102, celadon],
      [0.075, 0.135, celadon],
      [0.035, 0.167, celadon],
      [0.034, 0.193, celadon],
      [0.038, 0.2, bronze],
      [0.031, 0.2, celadon],
      [0.03, 0.158, celadon],
    ],
    16,
  );
  b.rod(joint, [x, deck + y + 0.156, z], [x, deck + y + 0.16, z], 0.031, 12);
}

export function plant(k: Parts, base: [number, number, number], phase: number) {
  k.contact(base, 0.515, 0.515, 0.53);
  k.contact(base, 0.414, 0.414, 0.69);
  k.turned(
    'metal',
    0xa28561,
    base,
    [
      [0.142, 0],
      [0.143, 0.014],
      [0.152, 0.022],
    ],
    40,
  );
  k.turned(
    'ceramic',
    0x638277,
    base,
    [
      [0.143, 0.014],
      [0.157, 0.023],
      [0.202, 0.232],
      [0.206, 0.251],
      [0.209, 0.268],
      [0.219, 0.362],
      [0.213, 0.419],
      [0.208, 0.426],
      [0.199, 0.426],
      [0.196, 0.399],
    ],
    40,
  );
  k.turned(
    'metal',
    0xc5a574,
    base,
    [
      [0.202, 0.232],
      [0.208, 0.236],
      [0.209, 0.247],
      [0.206, 0.251],
    ],
    40,
  );
  k.turned(
    'metal',
    0xc5a574,
    base,
    [
      [0.213, 0.419],
      [0.214, 0.428],
      [0.199, 0.428],
      [0.198, 0.424],
    ],
    40,
  );
  soilBed(k, base, phase, 0.198, 0.405);
  peaceLily(k, base, phase);
}
