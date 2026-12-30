import * as T from 'three/webgpu';
import { disc, frame, type Finishes } from './cockpit-hardware';
import type { Point, ShipId } from './spec';

const pi = Math.PI;
const socketY = 107;

export const comms = {
  'sky-gate': { side: 1, rail: 82, offset: 196, reach: 462, height: 592, twist: 0.055 },
  corona: { side: -1, rail: 39, offset: 188, reach: 469, height: 644, twist: -0.136 },
  nadir: { side: -1, rail: 106, offset: 253, reach: 506, height: 556, twist: 0.098 },
} as const;
type Mount = (typeof comms)[ShipId];

class Bends extends T.CatmullRomCurve3 {
  override getPointAt(t: number, p?: T.Vector3) {
    return this.getPoint(t, p);
  }
  override getTangentAt(t: number, p?: T.Vector3) {
    return this.getTangent(t, p);
  }
}

function cable(
  g: T.Group,
  m: T.Material,
  path: Point[],
  radius: number,
  steps: number,
  sides = 8,
  Curve = T.CatmullRomCurve3,
) {
  const line = new Curve(path.map((p) => new T.Vector3(...p)));
  line.arcLengthDivisions = Math.max(96, steps * 3);
  const tube = new T.TubeGeometry(line, steps, radius, sides);
  g.add(new T.Mesh(tube, m));
}

function stand(g: T.Group, m: Finishes, mount: Mount) {
  const { side: s, offset, reach, height } = mount;
  const x = -s * offset;
  const end = -s * reach;
  const y = height - 11;
  const base = frame(g, [0, 0, 0], -pi / 2);
  disc(base, m.rubber, [0, 0, -2], 27, 12, 20);
  disc(base, m.satin, [0, 0, 8], 26, 13, 20, 22);
  disc(base, m.carbon, [0, 0, 20], 21, 15, 20, 17);
  disc(base, m.accent, [0, 0, 27], 17.3, 4, 20);
  cable(
    g,
    m.satin,
    [
      [0, 23, 0],
      [0, 45, 0],
      [-s * 8, 61, 0],
      [-s * 24, 66, 0],
      [-s * 44, 66, 0],
      [x + 48 * s, 66, 0],
      [x + 28 * s, 66, 0],
      [x + 9 * s, 73, 0],
      [x, 96, 0],
      [x, 126, 0],
      [x, y - 62, 0],
      [x, y - 32, 0],
      [x - 8 * s, y - 8, 0],
      [x - 30 * s, y, 0],
      [x - 50 * s, y, 0],
      [end + 42 * s, y, 0],
      [end + 22 * s, y, 0],
      [end + 5 * s, y, 6],
      [end, y, 23],
      [end, y, 49],
    ],
    11,
    76,
    12,
    Bends,
  );
  const post = frame(g, [x, socketY, 0], -pi / 2);
  disc(post, m.carbon, [0, 0, 0], 21, 48, 20);
  for (const sign of [-1, 1]) disc(post, m.satin, [0, 0, 24 * sign], 22, 5, 20);
  disc(post, m.liner, [0, 0, 87], 13, 124, 20);
  disc(post, m.accent, [0, 0, 146], 13.4, 8, 20);
  const socket = frame(g, [x, socketY, 0]);
  disc(socket, m.satin, [0, 0, 21], 14, 10, 8);
  disc(socket, m.rubber, [0, 0, 28], 11, 8, 16);
  disc(socket, m.edge, [0, 0, 37], 9, 13, 16);
  disc(socket, m.rubber, [0, 0, 55], 8.5, 25, 16, 4.5);

  const saddle = frame(g, [end, y, 90]);
  disc(saddle, m.rubber, [0, 0, 0], 11.8, 83, 20);
  for (const d of [-1, 1]) disc(saddle, m.satin, [0, 0, d * 41], 15, 6, 20);
  disc(saddle, m.carbon, [0, 0, 45], 10, 4, 16);
  disc(saddle, m.accent, [0, 0, 48], 5, 3, 12);
}

type Profile = readonly (readonly [number, number])[];
function turn(profile: Profile, n: number, arc = pi) {
  return new T.LatheGeometry(
    profile.map(([r, z]) => new T.Vector2(r, z)),
    n,
    -arc,
    2 * arc,
  );
}

function band(g: T.Group, m: Finishes) {
  const layer = (mat: T.Material, shape: Profile, arc: number) => {
    const piece = turn(shape, 32, arc)
      .rotateX(-pi / 2)
      .translate(0, -100, 0);
    g.add(new T.Mesh(piece, mat));
    for (const side of [-1, 1]) {
      const edge = new T.Shape(shape.map(([r, z]) => new T.Vector2(r, -side * z)));
      const cap = new T.ShapeGeometry(edge)
        .rotateX((side * pi) / 2)
        .rotateZ(pi / 2 - side * arc)
        .translate(0, -100, 0);
      g.add(new T.Mesh(cap, mat));
    }
  };
  layer(
    m.satin,
    [
      [112, -11],
      [116, -11],
      [117, -9],
      [117, 9],
      [116, 11],
      [112, 11],
      [112, -11],
    ],
    1.45,
  );
  layer(
    m.grip,
    [
      [101, -17],
      [106, -22],
      [116, -22],
      [121, -16],
      [122, 13],
      [119, 20],
      [109, 22],
      [102, 18],
      [100, 11],
      [100, -12],
      [101, -17],
    ],
    1.08,
  );
  layer(
    m.accent,
    [
      [110, -21],
      [111, -23],
      [115, -23],
      [116, -21],
    ],
    1.05,
  );
  for (const s of [-1, 1]) {
    const slider = frame(g, [s * 113, -82, 0], pi / 2);
    disc(slider, m.liner, [0, 0, 0], 15, 35, 18);
    disc(slider, m.edge, [0, 0, 16], 15.5, 8, 18, 14);
    disc(slider, m.accent, [0, 0, 10], 15.4, 5, 18);
  }
}

function earpiece(g: T.Group, m: Finishes, id: ShipId, s: number) {
  const pad = frame(g, [s * 89, -156, 0], 0, (s * pi) / 2);
  const oval = (mat: T.Material, profile: Profile) => {
    const geo = turn(profile, 28)
      .rotateX(pi / 2)
      .scale(0.79, 1, 1);
    pad.add(new T.Mesh(geo, mat));
  };
  oval(m.grip, [
    [0, -19],
    [24, -19],
    [28, -28],
    [29, -35],
    [33, -41],
    [40, -43],
    [48, -40],
    [52, -34],
    [53, -23],
    [51, -14],
    [48, -10],
    [0, -10],
  ]);
  oval(m.liner, [
    [0, -13],
    [46, -13],
    [50, -11],
    [52, -6],
    [52, 1],
    [48, 8],
    [0, 8],
  ]);
  oval(id === 'corona' ? m.ivory : id === 'nadir' ? m.fascia : m.edge, [
    [46, 4],
    [50, 6],
    [48, 13],
    [42, 20],
    [30, 24],
    [0, 25],
  ]);
  oval(m.accent, [
    [50, 1],
    [52, 2],
    [52, 7],
    [48, 11],
  ]);
  oval(m.carbon, [
    [25, 22],
    [25, 25],
    [21, 28],
    [0, 28],
  ]);
  oval(m.satin, [
    [20, 27],
    [18, 29],
    [0, 29],
  ]);
  for (const d of [-1, 1]) {
    cable(
      g,
      m.satin,
      [
        [s * 113, -99, 0],
        [s * 108, -106, d * 21],
        [s * 100, -123, d * 40],
        [s * 96, -155, d * 42],
      ],
      4,
      10,
    );
    const pivot = frame(g, [s * 96, -156, d * 40], 0, d < 0 ? pi : 0);
    disc(pivot, m.rubber, [0, 0, 0], 11, 12, 16);
    disc(pivot, m.edge, [0, 0, 6], 8.3, 4, 16);
    disc(pivot, m.carbon, [0, 0, 9], 4.7, 3, 6);
  }
}

function microphone(g: T.Group, m: Finishes, s: number) {
  const mount = frame(g, [-s * 112, -166, 8], 0, (-s * pi) / 2);
  disc(mount, m.carbon, [0, 0, 7], 15, 16, 20);
  disc(mount, m.satin, [0, 0, 15], 10, 4, 20);
  disc(mount, m.accent, [0, 0, 18], 7, 3, 18);
  cable(
    g,
    m.rubber,
    [
      [-s * 120, -166, 14],
      [-s * 118, -182, 62],
      [-s * 95, -201, 104],
      [-s * 65, -209, 132],
      [-s * 32, -211, 142],
    ],
    4.4,
    20,
  );
  const mic = frame(g, [-s * 27, -211, 143], 0, s * 1.32);
  disc(mic, m.satin, [0, 0, -23], 6.4, 14, 16);
  const foam = turn(
    [
      [0, -21],
      [9, -20],
      [13, -15],
      [14, 9],
      [12, 16],
      [7, 20],
      [0, 21],
    ],
    20,
  ).rotateX(pi / 2);
  mic.add(new T.Mesh(foam, m.rubber));
}

function lead(g: T.Group, set: T.Group, m: Finishes, mount: Mount) {
  const { side: s, offset } = mount;
  const socket = -s * offset;
  const clamp = frame(set, [s * 89, -206, 0], pi / 2);
  disc(clamp, m.liner, [0, 0, 2], 9, 15, 12, 8);
  disc(clamp, m.rubber, [0, 0, 13], 6.7, 15, 12, 4.3);
  const anchor = new T.Vector3(s * 89, -225, 0).applyQuaternion(set.quaternion).add(set.position);
  const { x, y, z } = anchor;
  const path: Point[] = [
    [x, y, z],
    [x, y - 15, z],
  ];
  const turns = 16;
  const under = x + (socket - x) * 0.18;
  for (let k = 0; k <= turns * 10; k++) {
    const t = k / (turns * 10);
    const angle = t * turns * 2 * pi;
    const r = 8.4 * Math.min(1, k / 6, (turns * 10 - k) / 6);
    path.push([
      x + (under - x) * t * t + r * Math.sin(angle),
      y - 24 - t * (y - 121),
      z + r * Math.cos(angle),
    ]);
  }
  path.push(
    [under + s * 5, 76, z],
    [under + s * 25, 40, z + 5],
    [(socket + under) / 2, 26, 103],
    [socket - 23 * s, 41, 107],
    [socket, 75, 102],
    [socket, socketY, 88],
    [socket, socketY, 64],
  );
  cable(g, m.rubber, path, 2.5, 280, 6);
}

export function headset(p: T.Group, m: Finishes, id: ShipId) {
  const mount = comms[id];
  const { side, rail, twist, reach, height } = mount;
  const dock = frame(p, [-side * 1056, -762, rail]);
  dock.name = 'Radio dock';
  stand(dock, m, mount);
  const set = frame(dock, [-side * reach, height, 90], 0, twist);
  set.name = 'Watch headset';
  band(set, m);
  for (const s of [-1, 1]) earpiece(set, m, id, s);
  microphone(set, m, side);
  lead(dock, set, m, mount);
}
