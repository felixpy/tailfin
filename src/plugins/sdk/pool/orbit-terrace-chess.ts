import * as T from 'three/webgpu';
import { cardLamp, cardTable } from './orbit-terrace-light';
import { brass, fumed, honey } from './orbit-terrace-profile';
import type { Point, Shell, Stock } from './shell-parts';

const ivory: Stock = ['metal', 0xf3e3bd, 0.263, 0.018];
const horn: Stock = ['metal', 0x374347, 0.289, 0.044];
const squares: Stock = ['wood', 0x684937, 0.404, 0];
const maple: Stock = ['wood', 0xe5ca99, 0.386, 0];
const felt: Stock = ['metal', 0x1a322e, 0.83, 0];
const pitch = 0.087;
const fileOrder = [
  'rook',
  'knight',
  'bishop',
  'queen',
  'king',
  'bishop',
  'knight',
  'rook',
] as const;
type Man = (typeof fileOrder)[number] | 'pawn';
type Profile = readonly (readonly [height: number, radius: number])[];

function position() {
  const occupied = new Map<number, { type: Man; white: boolean }>();
  const at = (file: number, rank: number) => file + 8 * (8 - rank);
  for (const white of [true, false]) {
    for (const [file, type] of fileOrder.entries()) {
      occupied.set(at(file, white ? 1 : 8), { type, white });
      occupied.set(at(file, white ? 2 : 7), { type: 'pawn', white });
    }
  }
  const move = (x: number, rank: number, targetX: number, targetRank: number) => {
    const source = at(x, rank);
    occupied.set(at(targetX, targetRank), occupied.get(source)!);
    occupied.delete(source);
  };
  move(4, 2, 4, 4);
  move(4, 7, 4, 5);
  move(6, 1, 5, 3);
  move(1, 8, 2, 6);
  move(5, 1, 1, 5);
  move(0, 7, 0, 6);
  return occupied;
}

function turn(b: Shell, finish: Stock, profile: Profile, n = 16) {
  const shape = profile.map(([h, r]) => new T.Vector2(r / 1000, h / 1000));
  const section = new T.LatheGeometry(shape, n);
  b.append(finish, section, 0.116, 0.093, (_, v) => 0.792 + 0.208 * Math.min(1, v * 3));
}

function knight(b: Shell, finish: Stock, white: boolean) {
  const contour = new T.Shape();
  contour.moveTo(-13, 23);
  contour.bezierCurveTo(-8, 38, -21, 59, 2, 68);
  contour.lineTo(6, 73);
  contour.lineTo(7, 66);
  contour.quadraticCurveTo(11, 65, 12, 60);
  contour.lineTo(22, 51);
  contour.lineTo(19, 44);
  contour.lineTo(11, 46);
  contour.lineTo(4, 49);
  contour.bezierCurveTo(1, 36, 10, 34, 13, 23);
  contour.closePath();
  const head = new T.ExtrudeGeometry(contour, {
    depth: 12,
    bevelSize: 1.8,
    bevelThickness: 2,
    bevelSegments: 2,
    curveSegments: 5,
  });
  head
    .translate(0, 0, -6)
    .rotateY(white ? Math.PI / 2 : -Math.PI / 2)
    .scale(0.001, 0.001, 0.001);
  b.append(finish, head, 0.001, 0.001);
}

function carve(b: Shell, type: Man, white: boolean) {
  const finish = white ? ivory : horn;
  const r = type === 'pawn' ? 15 : 21;
  b.rod(felt, [0, 0, 0], [0, 0.0014, 0], (r - 1) / 1000, 16);
  turn(b, finish, [
    [1, r - 1],
    [2, r],
    [5, r],
    [9, r - 4],
    [11, r - 5],
    [12, r - 2],
    [14, r - 3],
  ]);
  if (type === 'knight') {
    turn(b, finish, [
      [14, 18],
      [18, 14],
      [22, 16],
      [24, 15],
      [24, 0],
    ]);
    knight(b, finish, white);
    return;
  }
  const neck = { pawn: 32, rook: 46, bishop: 51, queen: 61, king: 67 }[type];
  const w = type === 'pawn' ? 6 : type === 'rook' ? 12 : 8;
  turn(b, finish, [
    [14, r - 3],
    [19, w + 3],
    [neck - 7, w],
    [neck - 3, w + 1],
    [neck - 1, w + 5],
    [neck + 2, w + 5],
    [neck + 3, w],
    [neck + 3, 0],
  ]);
  if (type === 'pawn') {
    turn(
      b,
      finish,
      [
        [34, 5],
        [37, 9],
        [42, 10],
        [48, 8],
        [51, 4.6],
        [52, 0],
      ],
      12,
    );
  } else if (type === 'king') {
    turn(b, finish, [
      [68, 9],
      [77, 14],
      [82, 13],
      [85, 5],
      [85, 0],
    ]);
    b.block(finish, [0, 0.091, 0], [0.005, 0.017, 0.005], 0.001);
    b.block(finish, [0, 0.094, 0], [0.015, 0.004, 0.005], 0.001);
  } else if (type === 'queen') {
    turn(b, finish, [
      [63, 8],
      [71, 11],
      [78, 16],
      [80, 16],
      [78, 11],
      [81, 4],
      [85, 5],
      [89, 3],
      [90, 0],
    ]);
  } else if (type === 'bishop') {
    turn(b, finish, [
      [53, 7],
      [57, 12],
      [61, 12],
      [69, 8],
      [74, 3],
      [77, 4],
      [80, 2],
      [80, 0],
    ]);
    for (const side of [-1, 1]) {
      const at = (i: number, offset: number): Point => {
        const y = 59 + i * 2;
        const x = (y - 63) * 0.449 + offset * 0.88 * side;
        const radius = (y <= 61 ? 12 : y <= 69 ? 12 - (y - 61) * 0.5 : 8 - (y - 69)) + 0.13;
        return [x * 0.001, y * 0.001, side * Math.sqrt(radius * radius - x * x) * 0.001];
      };
      for (let i = 0; i < 6; i++) b.face(felt, [at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1)]);
    }
  } else {
    turn(b, finish, [
      [48, 13],
      [53, 16],
      [58, 16],
      [58, 0],
    ]);
    for (const s of [-1, 1]) {
      b.block(finish, [0, 0.061, s * 0.012], [0.013, 0.007, 0.006], 0.001);
      b.block(finish, [s * 0.012, 0.061, 0], [0.006, 0.007, 0.013], 0.001);
    }
  }
}

function shadow(type: Man, x: number, z: number, dx: number, dz: number) {
  const h = { pawn: 0.042, rook: 0.054, bishop: 0.061, knight: 0.055, queen: 0.076, king: 0.078 }[
    type
  ];
  const projection = h / (cardLamp[1] - cardTable - 0.022 - h);
  const soft = 0.299 * projection;
  const radius = type === 'pawn' ? 0.01 : 0.013;
  const centre = Math.hypot(dx - projection * x, dz - projection * z);
  const top = 1 - T.MathUtils.smoothstep(centre, Math.max(0, radius - soft), radius + soft);
  const limit = 1 - T.MathUtils.smoothstep(Math.max(Math.abs(dx), Math.abs(dz)), 0.032, pitch / 2);
  const foot = Math.max(0, Math.hypot(dx, dz) - (type === 'pawn' ? 0.014 : 0.02));
  return 1 - limit * Math.max(0.71 * Math.exp(-foot * 128), 0.49 * top);
}

export function chessboard(b: Shell) {
  const game = position();
  b.block(fumed, [0, 0.009, 0], [0.758, 0.018, 0.758], 0.005);
  b.block(honey, [0, 0.017, 0], [0.749, 0.007, 0.749], 0.002);
  b.block(brass, [0, 0.02, 0], [0.703, 0.003, 0.703], 0.001);
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 8; i++) {
      const piece = game.get(i + j * 8);
      const x = (i - 3.5) * pitch;
      const z = (j - 3.5) * pitch;
      b.translated([x, 0.022, z], () => {
        const steps = piece ? 10 : 1;
        const tile = new T.PlaneGeometry(pitch, pitch, steps, steps).rotateX(-Math.PI / 2);
        const uv = tile.getAttribute('uv');
        const dark = (i + j) % 2;
        const a = i + dark * 8,
          c = 7 - j;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, a + uv.getX(k), c + uv.getY(k));
        const light = 0.979 + 0.026 * Math.cos(72 * i + 144.3 * j);
        b.append(dark ? squares : maple, tile, pitch, pitch, (u, v) => {
          if (!piece) return light;
          return light * shadow(piece.type, x, z, (u - a - 0.5) * pitch, (c + 0.5 - v) * pitch);
        });
        if (piece) carve(b, piece.type, piece.white);
      });
    }
}
