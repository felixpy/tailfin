import * as T from 'three/webgpu';
import { pressureTile, waterTile, teaTile } from './promenade-doors-art';
import {
  type Kit,
  type Stock,
  brass,
  walnut,
  ink,
  steel,
  carbon,
  light,
  garnet,
  ready,
} from './promenade-furniture-kit';

const cold: Stock = [0x92dcee, 0.43, 0.1, 0, 1.4];
const nickel: Stock = [0x9b9e98, 0.32, 0.58];
const brassPlate: Stock = [0x987c55, 0.36, 0.61];
const china: Stock = [0xffffff, 0.25, 0.12, 0, 0.09];

const gauge = 0.499;
const panel = -0.654;
const sachet = { x: 1.179, y: 1.033, z: 0.598, pitch: -0.186 };
export function caddy(b: Kit) {
  const { x, y, z, pitch } = sachet;
  b.block(walnut, [x, 0.983, 0.551], [0.11, 0.016, 0.158], 0.004);
  b.block(ink, [x, 0.991, 0.551], [0.105, 0.004, 0.149], 0.001);
  for (const sign of [-1, 1]) {
    b.block(walnut, [x + sign * 0.05, 0.997, 0.551], [0.011, 0.031, 0.158], 0.003);
    b.block(walnut, [x, 0.995, 0.551 + sign * 0.074], [0.094, 0.029, 0.01], 0.003);
  }
  const stock: Stock[] = [
    [0x355d54, 0.47, 0.04],
    [0xc7bc9d, 0.71, 0.034],
    [0x9e6436, 0.47, 0.12],
  ];
  for (let j = 0; j < 8; j++) {
    const variation = Math.sin(2.46 * j);
    const cx = x + variation * 0.0026;
    const height = y + variation * 0.0023;
    const cz = z - j * 0.0142;
    const wrap = stock[Math.floor(j / 3)]!;
    b.block(wrap, [cx, height, cz], [0.078, 0.086, 0.008], 0.002, pitch);
    b.block(wrap, [cx, height + 0.043, cz - 0.008], [0.079, 0.008, 0.003], 0.001, pitch);
  }
}

export function instruments(prints: Kit) {
  const { x, y, z, pitch } = sachet;
  const stamp = new T.PlaneGeometry(0.075, 0.069)
    .translate(0, 0.007, 0.00445)
    .rotateX(pitch)
    .translate(x, y, z);
  prints.add([0xffffff, 0.64, 0.06, 0, 0.01], stamp, teaTile);

  prints.add(china, new T.CircleGeometry(0.057, 56).translate(gauge, 1.608, 0.688), pressureTile);
  prints.plate(
    [panel, 1.61, 0.684],
    0.178,
    0.088,
    waterTile,
    false,
    [0xffffff, 0.24, 0.1, 0, 0.82],
  );
}

function coldFace(b: Kit, x: number) {
  b.block(steel, [panel, 1.61, 0.665], [0.212, 0.121, 0.027], 0.012);
  b.block(ink, [panel, 1.61, 0.68], [0.201, 0.113, 0.006], 0.003);
  const button = x + 0.128;
  b.disc(nickel, [button, 1.61, 0.672], 0.053, 0.04, false, 0.048);
  b.disc(ink, [button, 1.61, 0.693], 0.043, 0.007, false);
  b.hoop(cold, [button, 1.61, 0.699], 0.036, 0.002);
  b.disc(steel, [button, 1.61, 0.701], 0.032, 0.015, false, 0.028);
  b.disc(nickel, [button, 1.61, 0.709], 0.023, 0.003, false);

  b.disc(steel, [x, 1.481, 0.556], 0.041, 0.036, true, 0.058);
  b.disc(ink, [x, 1.463, 0.556], 0.038, 0.011);
  b.disc(nickel, [x, 1.433, 0.556], 0.018, 0.052, true, 0.03);
  b.disc(steel, [x, 1.406, 0.556], 0.022, 0.021);
  b.disc(ink, [x, 1.395, 0.556], 0.016, 0.004);
  b.hoop(steel, [x, 1.394, 0.556], 0.019, 0.002, true);
  b.pin(ink, [x - 0.068, 1.36, 0.445], [x + 0.068, 1.36, 0.445], 0.017);
  for (const sign of [-1, 1])
    b.pin(steel, [x + sign * 0.042, 1.36, 0.445], [x + sign * 0.042, 1.256, 0.478], 0.007);
  b.block(steel, [x, 1.217, 0.484], [0.126, 0.123, 0.023], 0.01, -0.187);
  b.block([0x2d3738, 0.68, 0.08, 3], [x, 1.222, 0.497], [0.111, 0.103, 0.016], 0.007, -0.187);
}

function espressoFace(b: Kit, x: number) {
  b.disc(ink, [gauge, 1.608, 0.665], 0.077, 0.02, false);
  b.disc(brass, [gauge, 1.608, 0.678], 0.073, 0.018, false, 0.067);
  b.add(brass, new T.TorusGeometry(0.061, 0.006, 12, 56).translate(gauge, 1.608, 0.687));
  b.add(ink, new T.TorusGeometry(0.057, 0.0017, 6, 56).translate(gauge, 1.608, 0.688));
  b.pin(garnet, [gauge - 0.002, 1.596, 0.69], [gauge + 0.015, 1.651, 0.69], 0.0025, 7, 0.0008);
  b.disc(carbon, [gauge, 1.608, 0.691], 0.006, 0.006, false);

  const knob = x + 0.111;
  b.disc(ink, [knob, 1.608, 0.669], 0.064, 0.022, false);
  b.disc(brass, [knob, 1.608, 0.681], 0.06, 0.009, false);
  b.disc(ink, [knob, 1.608, 0.691], 0.049, 0.014, false);
  b.disc(walnut, [knob, 1.608, 0.71], 0.046, 0.036, false, 0.041);
  b.disc(brass, [knob, 1.608, 0.729], 0.026, 0.005, false, 0.023);
  b.disc(carbon, [knob, 1.608, 0.732], 0.009, 0.003, false);
  b.disc(brass, [knob, 1.608, 0.735], 0.007, 0.004, false);
  b.block(ink, [knob, 1.608, 0.737], [0.01, 0.0016, 0.001]);
  b.pin(brass, [knob + 0.024, 1.619, 0.717], [knob + 0.063, 1.646, 0.727], 0.011, 14);
  b.pin(walnut, [knob + 0.047, 1.638, 0.723], [knob + 0.096, 1.667, 0.737], 0.014, 14, 0.02);
  b.disc(ready, [knob, 1.686, 0.669], 0.006, 0.008, false);

  b.disc(nickel, [x, 1.49, 0.551], 0.079, 0.028);
  b.disc(brass, [x, 1.469, 0.551], 0.062, 0.023, true, 0.075);
  b.disc(ink, [x, 1.454, 0.551], 0.057, 0.013);
  b.disc(steel, [x, 1.436, 0.551], 0.051, 0.028, true, 0.064);
  b.disc(brass, [x, 1.417, 0.551], 0.038, 0.012, true, 0.049);
  b.disc(nickel, [x, 1.404, 0.551], 0.016, 0.018, true, 0.029);
  b.pin(steel, [x - 0.026, 1.392, 0.551], [x + 0.026, 1.392, 0.551], 0.01, 12);
  for (const sign of [-1, 1]) {
    const outlet = x + sign * 0.022;
    b.pin(steel, [outlet, 1.372, 0.551], [outlet, 1.396, 0.551], 0.009, 12, 0.011);
    b.pin(ink, [outlet, 1.371, 0.551], [outlet, 1.375, 0.551], 0.006, 12);
  }
  b.pin(steel, [x + 0.025, 1.437, 0.567], [x + 0.097, 1.427, 0.626], 0.011, 12, 0.016);
  b.pin(brass, [x + 0.073, 1.431, 0.607], [x + 0.09, 1.428, 0.621], 0.019, 14);
  b.pin(walnut, [x + 0.088, 1.428, 0.619], [x + 0.185, 1.413, 0.699], 0.018, 24, 0.022);
  b.pin(brass, [x + 0.184, 1.4132, 0.698], [x + 0.191, 1.412, 0.704], 0.024, 24, 0.021);

  b.disc(nickel, [x - 0.169, 1.487, 0.554], 0.023, 0.038);
  b.curve(
    steel,
    [
      [x - 0.169, 1.47, 0.554],
      [x - 0.187, 1.428, 0.58],
      [x - 0.19, 1.383, 0.59],
      [x - 0.19, 1.249, 0.59],
    ],
    0.0065,
  );
  b.pin(carbon, [x - 0.19, 1.325, 0.59], [x - 0.19, 1.382, 0.59], 0.012, 12);
  b.pin(nickel, [x - 0.19, 1.24, 0.59], [x - 0.19, 1.265, 0.59], 0.009, 10);
}

function grate(b: Kit, x: number, top: number, raised: boolean) {
  const w = raised ? 0.136 : 0.198,
    d = raised ? 0.101 : 0.117,
    z = 0.555;
  b.block(ink, [x, top - 0.016, z], [w * 2 + 0.008, 0.014, d * 2 + 0.008], 0.005);
  const plate = new T.Shape();
  plate.moveTo(-w, -d);
  plate.lineTo(w, -d);
  plate.lineTo(w, d);
  plate.lineTo(-w, d);
  plate.closePath();
  const count = raised ? 4 : 6;
  const slot = 0.005;
  for (let j = -count; j <= count; j++) {
    const u = j * 0.029;
    for (const dir of [-1, 1]) {
      const path = new T.Path();
      const start = dir < 0 ? -d + 0.021 : 0.016;
      const end = dir < 0 ? -0.016 : d - 0.021;
      path.absarc(u, start, slot, 0, -Math.PI, true);
      path.absarc(u, end, slot, Math.PI, 0, true);
      path.closePath();
      plate.holes.push(path);
    }
  }
  const g = new T.ExtrudeGeometry(plate, { depth: 0.004, curveSegments: 2, bevelEnabled: false });
  b.add(nickel, g.rotateX(-Math.PI / 2).translate(x, top - 0.004, z));
  for (const sign of [-1, 1]) {
    b.block(steel, [x + sign * (w + 0.002), top - 0.009, z], [0.005, 0.019, d * 2], 0.002);
    b.block(steel, [x, top - 0.009, z + sign * (d + 0.002)], [w * 2 + 0.008, 0.019, 0.005], 0.002);
  }
  if (!raised) return;
  b.pin(carbon, [x - 0.173, 1.211, 0.449], [x + 0.173, 1.211, 0.449], 0.016);
  for (const sign of [-1, 1]) {
    const hinge = x + sign * 0.124;
    b.pin(steel, [hinge - 0.019, 1.211, 0.449], [hinge + 0.019, 1.211, 0.449], 0.019);
    b.pin(nickel, [hinge, 1.099, 0.43], [hinge, 1.21, 0.614], 0.01, 8);
    b.block(ink, [hinge, 1.099, 0.439], [0.049, 0.05, 0.016], 0.006);
  }
}

export function applianceGrain(g: T.BufferGeometry) {
  const stock = g.getAttribute('coat'),
    uv = g.getAttribute('uv');
  for (let i = 0; i < stock.count; i++) {
    if (stock.getZ(i) === 1) uv.setXY(i, uv.getX(i) * 2.8, uv.getY(i) * 4.3);
  }
}

export function dispenser(b: Kit, x: number) {
  const hot = x > 0;
  const trim = hot ? brass : steel;
  b.block(ink, [x, 0.962, 0.464], [0.472, 0.032, 0.459], 0.009);
  b.block(steel, [x, 1.317, 0.314], [0.46, 0.732, 0.192], 0.032);
  b.block(carbon, [x, 1.625, 0.441], [0.47, 0.265, 0.443], 0.038);
  b.block(trim, [x, 1.73, 0.446], [0.474, 0.054, 0.445], 0.023);
  b.block(ink, [x, 1.609, 0.651], [0.421, 0.177, 0.035], 0.017);
  b.block(carbon, [x, 1.239, 0.413], [0.396, 0.5, 0.022]);
  b.block(hot ? brassPlate : nickel, [x, 1.231, 0.425], [0.369, 0.489, 0.023]);
  b.block(hot ? light : cold, [x, 1.479, 0.444], [0.319, 0.012, 0.035], 0.004);
  grate(b, x, 0.999, false);
  if (hot) {
    espressoFace(b, x);
    grate(b, x, 1.226, true);
  } else coldFace(b, x);
}
