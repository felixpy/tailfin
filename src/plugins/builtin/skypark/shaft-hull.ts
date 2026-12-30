import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { pressureFinish } from './shaft-coating';
import {
  Parts,
  type Stock,
  axis,
  bearing,
  bed,
  bore,
  corner,
  frame,
  ledge,
  lip,
  pitch,
  polar,
  rubber,
  sector,
  shell,
  shoulder,
  slate,
  steel,
  thickness,
  titanium,
  wetFace,
} from '@/plugins/sdk/pool/shaft-parts';

const segments = 48;
const rim = bore + 0.3;
const wall = bore + 0.19;
const glazing: Stock = ['alloy', 0x172e35, 0.092, 0.108];
const name = 'Dive · pressure hull';

function port(parts: Parts, y: number) {
  const count = 32;
  const contour = (width: number, r: number) =>
    Array.from({ length: count }, (_, i) => {
      const k = i % 8;
      const offset = [0, 0.54, 0.86, 0.94, 1, 1.06, 1.14, 1.46][k]!;
      const angle = ((2 * Math.floor(i / 8) + offset) * Math.PI) / 4;
      const u = Math.cos(angle),
        v = Math.sin(angle);
      const longest = Math.max(Math.abs(u), Math.abs(v));
      const flat = frame - corner;
      const arc = width - flat;
      const t = width / longest;
      const shortest = Math.min(Math.abs(u), Math.abs(v));
      const scale =
        shortest * t <= flat
          ? t
          : flat * (longest + shortest) + Math.sqrt(arc * arc - (flat * (longest - shortest)) ** 2);
      const x = width ? u * scale : ((u / longest) * bore * sector) / 2;
      const h = width ? v * scale : ((v / longest) * pitch) / 2;
      return polar(bearing + x / bore, r, y + h);
    });
  const face = wetFace + thickness;
  const pane = contour(frame, face);
  const add = (stock: Stock, rows: (typeof pane)[]) => {
    const geometry = new T.BufferGeometry();
    const positions: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    rows.forEach((row, k) => {
      for (let i = 0; i < count; i++) {
        const p = row[i]!;
        positions.push(...p);
        uv.push(p[2], p[1]);
        const a = k * count + i,
          b = k * count + ((i + 1) % count);
        if (k === 0) {
          if (rows.length === 1) indices.push(count, b, a);
        } else indices.push(a - count, b - count, a, b - count, b, a);
      }
    });
    if (rows.length === 1) {
      positions.push(...polar(bearing, face, y));
      uv.push(0, y);
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    if (rows.length === 1) {
      const normal = geometry.getAttribute('normal');
      for (let i = 0; i <= count; i++)
        normal.setXYZ(i, positions[3 * i]! / face, 0, (positions[3 * i + 2]! - axis) / face);
    }
    parts.add(stock, geometry);
  };
  const gasket = contour(frame + 0.09, face - 0.018);
  const flange = contour(frame + 0.24, wall);
  add(glazing, [pane]);
  add(rubber, [pane, gasket]);
  const seat = contour(frame + 0.118, rim - 0.029);
  add(lip, [gasket, seat]);
  add(casting, [seat, contour(frame + 0.133, rim), contour(frame + 0.182, rim)]);
  add(satin, [contour(frame + 0.182, rim), contour(frame + 0.203, rim - 0.016), flange]);
  add(shell, [flange, contour(0, wall)]);
  const knuckle = frame - corner + (corner + 0.161) * Math.SQRT1_2;
  for (const x of [-knuckle, knuckle])
    for (const side of [-1, 1]) {
      const a = bearing + x / bore;
      const t = y + side * knuckle;
      parts.pin(titanium, polar(a, rim - 0.005, t), polar(a, rim, t), 0.031, 6);
    }
}

const fairing: Stock = ['alloy', 0xc8cdca, 0.354, 0.14];
const seams: Stock = ['alloy', 0x899495, 0.422, 0.49];
const inlay: Stock = ['alloy', 0xcf7336, 0.348, 0.14];

const casting: Stock = ['alloy', 0xb7bdb9, 0.337, 0.38];
const keeper: Stock = ['alloy', 0x888e8a, 0.277, 0.484];
const satin: Stock = ['alloy', 0xabbcbf, 0.26, 0.571];

function saddle(parts: Parts) {
  const liner = -1.56;
  const underside = -0.91 - 1.51 / 2;
  const stop = 3.94 - 0.226 / 2;
  const boss = new T.LatheGeometry(
    [
      new T.Vector2(5.304, underside),
      new T.Vector2(5.304, liner - 0.031),
      new T.Vector2(5.268, liner),
      new T.Vector2(3.811, liner),
    ],
    segments * 2,
  );
  const positions = boss.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    if (Math.abs(x) <= stop) continue;
    positions.setX(i, Math.sign(x) * stop);
    positions.setZ(i, (positions.getZ(i) * stop) / Math.abs(x));
  }
  boss.computeVertexNormals();
  parts.add(keeper, boss.translate(0, 0, axis));
  const y = underside - 0.147;
  parts.arc(
    casting,
    [
      [3.822, y],
      [5.446, y],
      [5.536, underside - 0.088],
      [5.536, underside - 0.039],
      [5.496, underside],
      [3.822, underside],
    ],
    segments,
  );
  return y;
}

function ferrule(parts: Parts, sole: number) {
  const crown = [4.704, -2.773] as const;
  const throat = 3.822;
  const flange = [9.094, -7.41] as const;
  parts.arc(
    titanium,
    [
      [throat, -2.12],
      [throat, ledge],
      [3.49, ledge],
    ],
    segments,
  );
  parts.arc(
    seams,
    [
      [3.808, -1.984],
      [4.032, -1.984],
      [4.032, sole],
      [3.81, sole],
    ],
    segments,
  );
  parts.arc(
    keeper,
    [
      [4.004, -2.139],
      [4.423, -2.104],
      [4.523, -2.035],
      [4.523, sole - 0.055],
      [4.453, sole - 0.012],
      [4.015, sole - 0.012],
    ],
    segments,
  );
  parts.arc(
    satin,
    [
      [4.429, -2.036],
      [4.795, -2.036],
      [4.883, -1.993],
      [5.206, sole - 0.124],
      [5.241, sole - 0.082],
      [5.228, sole - 0.043],
      [4.432, sole - 0.043],
    ],
    segments,
  );
  parts.arc(
    titanium,
    [
      [5.194, sole - 0.077],
      [5.277, sole - 0.06],
      [5.277, sole - 0.009],
      [5.221, sole],
      [4.393, sole],
    ],
    segments,
  );
  parts.arc(
    satin,
    [
      [4.11, -2.232],
      [4.368, -2.187],
      [4.465, -2.131],
      [4.465, -2.091],
      [4.377, -2.06],
    ],
    segments,
  );
  parts.arc(
    lip,
    [crown, [4.898, -2.746], [4.898, -2.586], [4.447, -2.23], [4.398, -2.17], [4.316, -2.131]],
    segments,
  );
  parts.arc(fairing, [flange, [9.026, -7.263], [8.776, -6.979], crown], segments);
  const shoe = new T.Shape();
  shoe.moveTo(4.195, -2.051);
  shoe.lineTo(4.69, -2.051);
  shoe.lineTo(6.249, -3.842);
  shoe.lineTo(6.249, -3.968);
  shoe.lineTo(5.755, -3.968);
  shoe.lineTo(4.195, -2.392);
  shoe.closePath();
  const rib = new T.ExtrudeGeometry(shoe, {
    depth: 0.356,
    bevelSegments: 1,
    bevelSize: 0.036,
    bevelThickness: 0.037,
  }).translate(0, 0, -0.178);
  for (let i = 0; i < 12; i++) {
    const a = i * sector;
    parts.add(
      casting,
      rib
        .clone()
        .rotateY(Math.PI / 2 - a)
        .translate(0, 0, axis),
    );
    parts.panel(satin, a, 6.059, -4.01, [0.63, 0.132, 0.611]);
    for (const y of [-2.315, -3.674]) {
      const r = 4.738 + (-2.051 - y) * (1.559 / 1.791);
      parts.pin(lip, polar(a, r - 0.061, y - 0.053), polar(a, r + 0.022, y + 0.019), 0.135, 10);
      parts.pin(steel, polar(a, r + 0.015, y + 0.013), polar(a, r + 0.069, y + 0.06), 0.094, 6);
    }
    parts.panel(keeper, a, 4.409, -2.019, [0.638, 0.143, 0.803]);
  }
  rib.dispose();
  parts.arc(
    keeper,
    [
      [6.17, -4.393],
      [6.381, -4.368],
      [6.497, -4.247],
      [6.497, -4.12],
      [6.416, -4.067],
      [5.858, -4.067],
    ],
    segments,
  );
  parts.arc(
    satin,
    [
      [6.449, -4.146],
      [6.51, -4.117],
      [6.509, -4.081],
      [6.443, -4.037],
      [5.883, -4.037],
    ],
    segments,
  );
  parts.arc(
    lip,
    [
      [6.365, -4.485],
      [6.462, -4.422],
      [6.461, -4.349],
      [6.301, -4.321],
    ],
    segments,
  );
  parts.arc(slate, [[wall, shoulder], [9.24, -7.705], flange], segments);
  parts.arc(
    steel,
    [
      [9.21, -7.688],
      [9.267, -7.66],
      [9.267, -7.604],
      [9.201, -7.593],
    ],
    segments,
  );
  parts.arc(
    inlay,
    [
      [9.185, -7.59],
      [9.207, -7.587],
      [9.16, -7.491],
      [9.104, -7.481],
    ],
    segments,
  );
}

function sump(parts: Parts) {
  parts.arc(
    lip,
    [
      [8.31, bed - 0.66],
      [8.96, bed - 0.496],
      [rim, bed - 0.228],
      [rim, bed],
      [wall, bed],
    ],
    segments,
  );
  parts.arc(
    keeper,
    [
      [7.81, bed - 0.66],
      [8.028, bed - 0.621],
      [8.31, bed - 0.66],
    ],
    segments,
  );
  parts.arc(
    fairing,
    [
      [3.14, bed - 1.02],
      [3.62, bed - 1.02],
      [3.893, bed - 0.903],
      [6.144, bed - 0.787],
      [6.298, bed - 0.853],
      [7.286, bed - 0.853],
      [7.45, bed - 0.79],
      [7.661, bed - 0.742],
      [7.81, bed - 0.66],
    ],
    segments,
  );
  parts.arc(
    lip,
    [
      [2.789, bed - 0.91],
      [2.842, bed - 1.043],
      [2.93, bed - 1.108],
      [3.03, bed - 1.108],
      [3.14, bed - 1.02],
    ],
    segments,
  );
  parts.arc(
    seams,
    [
      [2.392, bed - 0.942],
      [2.432, bed - 0.91],
      [2.789, bed - 0.91],
    ],
    segments,
  );
  parts.arc(
    casting,
    [
      [1.769, bed - 1.118],
      [2.196, bed - 1.118],
      [2.361, bed - 1.035],
      [2.405, bed - 0.918],
    ],
    segments,
  );
  parts.arc(
    steel,
    [
      [1.549, bed - 1.052],
      [1.638, bed - 1.139],
      [1.779, bed - 1.139],
      [1.868, bed - 1.052],
    ],
    segments,
  );
  parts.add(
    seams,
    new T.CircleGeometry(1.662, segments).rotateX(Math.PI / 2).translate(0, bed - 1.067, axis),
  );
  for (const sign of [-1, 1]) {
    parts.panel(keeper, 0, 0.001, bed - 1.098, [0.289, 0.116, 1.487], 0, sign * 0.729);
    parts.panel(casting, 0, 0.001, bed - 1.157, [0.139, 0.09, 1.263], 0, sign * 0.729);
  }
  for (let i = 0; i < 12; i++) {
    const a = sector * i;
    parts.panel(keeper, a, 6.79, bed - 0.867, [0.706, 0.062, 0.524]);
    parts.panel(casting, a, 6.79, bed - 0.908, [0.628, 0.044, 0.453]);
    parts.panel(lip, a, 6.79, bed - 0.932, [0.292, 0.01, 0.102]);
    for (const t of [-0.228, 0.228])
      parts.pin(steel, polar(a, 6.79, bed - 0.924, t), polar(a, 6.79, bed - 0.956, t), 0.039, 6);

    if (i % 2 === 0) parts.panel(satin, a, 2.456, bed - 1.061, [0.245, 0.205, 0.991]);
    parts.pin(steel, polar(a, 2.62, bed - 0.905), polar(a, 2.62, bed - 0.964), 0.068, 6);
  }
}

function riser(parts: Parts, a: number, y: number, rigid: boolean) {
  const half = pitch / 2;
  const h = half - 0.187;
  const width = rigid ? 0.268 : 0.103;
  parts.panel(rigid ? titanium : seams, a, 9.197, y, [width * 2, h * 2, 0.112]);
  if (rigid) parts.panel(lip, a, 9.25, y, [0.341, 2 * h - 0.45, 0.046]);
  for (const s of [-1, 1]) {
    parts.panel(rigid ? steel : lip, a, 9.217, y + s * (h - 0.11), [
      2 * width + 0.035,
      0.239,
      0.137,
    ]);
    parts.pin(
      rubber,
      polar(a, 9.28, y + s * (h - 0.11)),
      polar(a, 9.29, y + s * (h - 0.11)),
      0.051,
      8,
    );
  }
}

function instrument(parts: Parts, a: number, y: number) {
  parts.panel(titanium, a, 9.173, y, [1.298, 1.713, 0.102], 0.042);
  parts.panel(seams, a, 9.219, y, [1.246, 1.658, 0.028]);
  parts.panel(fairing, a, 9.234, y, [1.178, 1.588, 0.028]);
  parts.panel(titanium, a, 9.249, y + 0.27, [0.839, 0.457, 0.019]);
  parts.panel(lip, a, 9.262, y + 0.27, [0.779, 0.402, 0.015]);
  parts.panel(rubber, a, 9.273, y + 0.27, [0.711, 0.329, 0.013]);
  parts.panel(inlay, a, 9.279, y + 0.319, [0.365, 0.025, 0.01], 0, -0.104);
  parts.panel(steel, a, 9.28, y + 0.198, [0.488, 0.024, 0.009], 0, -0.042);
  parts.panel(slate, a, 9.251, y - 0.381, [0.377, 0.14, 0.017]);
  parts.panel(steel, a, 9.265, y - 0.366, [0.298, 0.043, 0.017]);
  for (const t of [-0.522, 0.522]) {
    for (const dy of [-0.716, 0.716]) {
      const at = y + dy;
      parts.pin(titanium, polar(a, 9.243, at, t), polar(a, 9.257, at, t), 0.038, 8);
      parts.pin(steel, polar(a, 9.256, at, t), polar(a, 9.266, at, t), 0.023, 6);
    }
  }
}

function body(parts: Parts, sole: number) {
  for (const s of [-1, 1]) instrument(parts, bearing + s * sector, shoulder - 0.374 * pitch);
  ferrule(parts, sole);
  const start = Math.PI - bearing + sector / 2;
  parts.arc(
    shell,
    [
      [wall, bed],
      [wall, shoulder],
    ],
    44,
    start,
    2 * Math.PI - sector,
  );
  for (let j = 0; j < 5; j++) {
    const y = shoulder - (j + 0.5) * pitch;
    port(parts, y);
    for (const s of [-1, 1]) {
      for (const k of [0, 2, 5]) riser(parts, bearing + s * (k + 0.5) * sector, y, k === 5);
    }
  }
  for (let j = 0; j <= 5; j++) {
    const y = shoulder - j * pitch + (j === 0 ? -0.097 : j === 5 ? 0.097 : 0);
    parts.arc(
      slate,
      [
        [bore + 0.126, y - 0.114],
        [rim - 0.013, y - 0.114],
        [rim, y - 0.079],
        [rim, y + 0.079],
        [rim - 0.013, y + 0.114],
        [bore + 0.126, y + 0.114],
      ],
      segments,
    );
  }
  sump(parts);
}

export function attachShaftHull(ctx: VehicleContext, exterior: T.Group): void {
  const room = exterior.getObjectByName('Dive shaft shell');
  if (!room || room.getObjectByName(name)) return;
  const parts = new Parts();
  body(parts, ctx.id === 'sky-gate' ? -1.86 : ctx.id === 'corona' ? saddle(parts) : ledge);
  const assembly = parts.build(ctx, pressureFinish);
  assembly.name = name;
  room.add(assembly);
}
