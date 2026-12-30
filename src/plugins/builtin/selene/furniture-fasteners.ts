import * as T from 'three/webgpu';
import { gunmetal, half, ink, orange, rubber, zinc, type Kit } from './furniture-kit';

function stud(k: Kit, x: number, y: number, z: number, r: number) {
  k.round(zinc, [x, y + 0.0006, z], r, 0.0016, 'alloy', 'y', r * 0.81, 12);
  k.round(ink, [x, y + 0.0015, z], r * 0.43, 0.0004, 'matte', 'y', r * 0.43, 6);
}

function keeper(k: Kit, x: number, width: number, color: number) {
  const y = 0.0267,
    base = 0.004,
    radius = 0.02226,
    foot = 0.0385;
  const a = Math.acos(radius / Math.hypot(foot, y - base)) - Math.atan2(y - base, foot);
  const strap = new T.Shape();
  strap.moveTo(-foot - 0.0025, base);
  strap.absarc(0, y, radius + 0.002, Math.PI - a, a, true);
  strap.lineTo(foot + 0.0025, base);
  strap.lineTo(foot, base);
  strap.absarc(0, y, radius, a, Math.PI - a, false);
  strap.lineTo(-foot, base);
  strap.closePath();
  const band = new T.ExtrudeGeometry(strap, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 10,
  });
  k.part(band.rotateY(-half).translate(x + width / 2, 0, 0), color, 'fabric');
}

export function driverCradle(k: Kit) {
  k.box(0x1f292b, [-0.018, 0.002, 0], [0.336, 0.004, 0.114], 0.0018, 'rubber');
  for (const side of [-1, 1]) {
    k.box(0x4a5759, [-0.018, 0.0042, side * 0.054], [0.325, 0.0013, 0.002], 0.0006, 'matte');
    stud(k, 0.135, 0.004, side * 0.042, 0.0047);
    stud(k, -0.17, 0.004, side * 0.042, 0.0047);
    k.box(gunmetal, [0.067, 0.005, 0.043 * side], [0.032, 0.0023, 0.014], 0.001, 'anodised');
    stud(k, 0.067, 0.0061, side * 0.045, 0.0038);
  }
  k.box(0x3a464b, [-0.1495, 0.0112, 0], [0.034, 0.0148, 0.011], 0.0025, 'anodised');
  const socket = new T.LatheGeometry(
    [
      new T.Vector2(0.009, -0.017),
      new T.Vector2(0.009, 0.015),
      new T.Vector2(0.007, 0.017),
      new T.Vector2(0.0043, 0.017),
      new T.Vector2(0.0043, -0.017),
      new T.Vector2(0.009, -0.017),
    ],
    20,
  );
  k.part(socket.rotateZ(-half).translate(-0.1495, 0.0267, 0), gunmetal, 'anodised');
  k.round(rubber, [-0.166, 0.0267, 0], 0.0091, 0.003, 'rubber', 'x', 0.009, 18);
  k.box(rubber, [0.119, 0.016, 0], [0.008, 0.024, 0.026], 0.003, 'rubber');
  keeper(k, 0.067, 0.018, 0xba552c);
  for (const side of [-1, 1]) keeper(k, 0.067 + 0.01 * side, 0.002, 0xdca873);
}

export function journalBand(k: Kit) {
  k.at([0.144, 0, 0], [0, -0.053, 0], () => {
    const loop = new T.Shape();
    loop.moveTo(-0.146, 0);
    loop.lineTo(-0.146, 0.039);
    loop.quadraticCurveTo(-0.146, 0.047, -0.138, 0.047);
    loop.lineTo(0.138, 0.047);
    loop.quadraticCurveTo(0.146, 0.047, 0.146, 0.039);
    loop.lineTo(0.146, 0);
    loop.lineTo(0.1434, 0);
    loop.lineTo(0.1434, 0.039);
    loop.quadraticCurveTo(0.1434, 0.045, 0.138, 0.045);
    loop.lineTo(-0.138, 0.045);
    loop.quadraticCurveTo(-0.1434, 0.045, -0.1434, 0.039);
    loop.lineTo(-0.1434, 0);
    loop.closePath();
    const band = new T.ExtrudeGeometry(loop, {
      depth: 0.016,
      curveSegments: 6,
      bevelEnabled: false,
    });
    k.part(band.rotateY(-half).translate(0.008, 0, 0), 0x9d5c35, 'fabric');
    for (const s of [-1, 1]) {
      k.box(0x3f4845, [0, 0.002, s * 0.1505], [0.025, 0.004, 0.014], 0.0017, 'anodised');
      stud(k, 0, 0.004, s * 0.152, 0.0035);
    }
    k.box(0xd4a16a, [0.0052, 0.04708, 0], [0.001, 0.00024, 0.273], 0, 'fabric');
    k.box(0x5e4430, [0, 0.0473, 0.102], [0.0165, 0.001, 0.017], 0.0004, 'fabric');
    for (const z of [0.094, 0.11])
      k.box(0xa68860, [0, 0.0479, z], [0.016, 0.0003, 0.001], 0, 'fabric');
  });
}

export function spoolLock(k: Kit) {
  k.round(gunmetal, [0, 0.023, 0], 0.0248, 0.046, 'anodised', 'y', 0.0248, 28);
  k.round(zinc, [0, 0.0462, 0], 0.0197, 0.0018, 'alloy', 'y', 0.0188);
  k.at([0, 0.0481, 0], [0, -0.41, 0], () => {
    k.box(orange, [0, 0, 0], [0.068, 0.004, 0.012], 0.0018);
    stud(k, 0, 0.002, 0, 0.0047);
  });
}

export function shelfBand(k: Kit) {
  const path = new T.Shape();
  path.moveTo(-0.296, 0.527);
  path.lineTo(-0.236, 0.556);
  path.quadraticCurveTo(-0.212, 0.58, -0.192, 0.58);
  path.lineTo(0.548, 0.579);
  path.quadraticCurveTo(0.554, 0.579, 0.572, 0.568);
  path.lineTo(0.63, 0.532);
  path.lineTo(0.63, 0.526);
  path.lineTo(0.57, 0.564);
  path.quadraticCurveTo(0.554, 0.575, 0.548, 0.575);
  path.lineTo(-0.192, 0.576);
  path.quadraticCurveTo(-0.212, 0.576, -0.235, 0.551);
  path.lineTo(-0.296, 0.521);
  path.closePath();
  const band = new T.ExtrudeGeometry(path, { depth: 0.022, curveSegments: 5, bevelEnabled: false });
  k.part(band.rotateX(half).rotateZ(-0.013).translate(0, 1.169, 0), 0x78807a, 'fabric');
  for (const x of [-0.287, 0.62]) {
    const y = 1.158 - 0.013 * x;
    k.box(rubber, [x, y, 0.525], [0.032, 0.051, 0.052], 0.004, 'rubber');
    k.round(zinc, [x, y, 0.552], 0.0065, 0.004, 'alloy', 'z', 0.005, 12);
    k.round(ink, [x, y, 0.554], 0.0027, 0.0007, 'matte', 'z', 0.0027, 6);
  }
  k.at([0.136, 1.156, 0.578], [0, 0, -0.013], () => {
    k.box(0x877558, [0, 0, 0], [0.044, 0.032, 0.009], 0.003, 'anodised');
    k.box(0x313b37, [0, 0, 0.004], [0.033, 0.025, 0.005], 0.002, 'rubber');
    k.box(0x9d7451, [0.028, 0, 0.009], [0.081, 0.02, 0.006], 0.001, 'fabric');
    k.box(zinc, [-0.002, 0, 0.013], [0.006, 0.028, 0.004], 0.0017, 'alloy');
    k.box(0x4b5145, [0.046, 0, 0.008], [0.011, 0.025, 0.012], 0.002, 'fabric');
  });
}

export function flaskSocket(k: Kit) {
  const lip = new T.LatheGeometry(
    [
      new T.Vector2(0.071, 0),
      new T.Vector2(0.071, 0.015),
      new T.Vector2(0.068, 0.024),
      new T.Vector2(0.065, 0.027),
      new T.Vector2(0.063, 0.027),
      new T.Vector2(0.062, 0.009),
      new T.Vector2(0.062, 0),
    ],
    32,
  );
  k.part(lip, 0x2b3539, 'rubber');
  k.box(gunmetal, [0, 0.004, 0.073], [0.025, 0.008, 0.024], 0.003, 'anodised');
  stud(k, 0, 0.008, 0.076, 0.0048);
}
