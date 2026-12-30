import * as THREE from 'three/webgpu';
import { deckFrame, type DeckFrame } from './deck-frame';
import { deckHardware } from './deck-hardware';
import { deckPortal } from './deck-portal';
import { gallery } from './deck-gallery';
import { deckMaterial, entranceSign } from './deck-surfaces';
import { touchPoints } from './deck-touch';
import type { Point, ShipContext } from './spec';

const chalk = 0xe6e6de;
const silver = 0xb9c4c9;
const zinc = 0x727f8b;
const carbon = 0x253039;
const rubber = 0x101921;
const tungsten = 0xe8a553;
const accents = { 'sky-gate': 0xe06628, corona: 0xb68647, nadir: 0xbe3d31 };

function profile(inset = 0) {
  const shape = new THREE.Shape();
  const x = 3 - inset;
  const cut = 0.87 - 0.58 * inset;
  shape.moveTo(-x, inset);
  shape.lineTo(x, inset);
  shape.lineTo(x, 12 - inset - cut);
  shape.lineTo(x - cut, 12 - inset);
  shape.lineTo(-x + cut, 12 - inset);
  shape.lineTo(-x, 12 - inset - cut);
  shape.closePath();
  return shape;
}

function walkway(ctx: ShipContext, index: number) {
  const floor = ctx.bag.track(
    new THREE.ExtrudeGeometry(profile(), { depth: 0.003, bevelEnabled: false }),
  );
  const uv = floor.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / 6 + 0.5, uv.getY(i) / 12);
  }
  floor.rotateX(-Math.PI / 2).translate(0, -0.003, 0);
  const mesh = new THREE.Mesh(floor, deckMaterial(ctx, index));
  mesh.name = 'Jump surface';
  mesh.receiveShadow = true;
  return mesh;
}

function structure(frame: DeckFrame, accent: number) {
  const { graphite, painted, steel, lights } = frame;
  const shell = new THREE.ExtrudeGeometry(profile(0.032), {
    depth: 0.21,
    bevelThickness: 0.024,
    bevelSize: 0.024,
    bevelSegments: 2,
  });
  graphite.add(carbon, shell.rotateX(-Math.PI / 2).translate(0, -0.237, 0));
  painted.box(chalk, [0, -0.293, -5.51], 5.7, 0.138, 10.96, 0.04);
  steel.box(silver, [0, -0.05, -11.988], 4.23, 0.096, 0.024, 0.01);
  painted.box(accent, [0, -0.151, -11.995], 2.028, 0.092, 0.01);
  for (const s of [-1, 1]) {
    painted.box(accent, [s * 1.632, -0.151, -11.995], 0.615, 0.092, 0.01);
    steel.box(zinc, [s * 1.17, -0.151, -11.988], 0.287, 0.092, 0.017);
    for (const offset of [-0.101, 0.101]) {
      const anchor = s * (1.17 + offset);
      steel.rod(silver, [anchor, -0.151, -11.994], [anchor, -0.151, -12], 0.024, 6);
    }
    graphite.box(rubber, [s * 1.17, -0.151, -11.996], 0.113, 0.034, 0.007);
    lights.box(tungsten, [s * 2.029, -0.151, -11.994], 0.124, 0.049, 0.011);
    const x = s * 2.35;
    graphite.box(zinc, [x, -0.455, -5.35], 0.26, 0.21, 10.7);
    graphite.box(zinc, [x, -1.29, 0], 0.53, 2.75, 0.38, 0.046);
    painted.box(accent, [s * 2.977, -0.141, -5.53], 0.045, 0.098, 10.99);
    for (let j = 0; j < 9; j++) {
      const start = Math.max(1.69, 1.21 + j * 1.2);
      const end = Math.min(11.78, 2.39 + j * 1.2);
      const z = -(start + end) / 2;
      const length = end - start;
      graphite.box(rubber, [s * 1.17, 0, z], 0.068, 0.012, length);
      steel.box(silver, [s * 1.17, 0.006, z], 0.049, 0.005, length - 0.052);
      lights.box(tungsten, [s * 1.17, 0.009, z], 0.023, 0.004, length - 0.122);
      for (const edge of [-1, 1]) {
        const bolt = z + edge * (length / 2 - 0.052);
        steel.rod(zinc, [s * 1.29, 0, bolt], [s * 1.29, 0.004, bolt], 0.022, 8);
        graphite.rod(rubber, [s * 1.29, 0.004, bolt], [s * 1.29, 0.005, bolt], 0.009, 6);
      }
    }
  }
}

function stanchion(frame: DeckFrame, s: number, z: number) {
  const { graphite, steel, painted } = frame;
  const x = s * 2.812;
  graphite.box(carbon, [x, 0.081, z], 0.216, 0.162, 0.32, 0.024);
  steel.box(zinc, [x, 0.158, z], 0.202, 0.048, 0.276, 0.014);
  graphite.box(rubber, [x, 0.179, z], 0.113, 0.024, 0.297, 0.009);
  for (const a of [-1, 1]) {
    const socket: Point = [x - 0.072 * s, 0.179, z + 0.094 * a];
    steel.rod(silver, socket, [socket[0], 0.192, socket[2]], 0.021, 12);
    graphite.rod(carbon, socket, [socket[0], 0.193, socket[2]], 0.009, 6);
  }
  const web = new THREE.Shape();
  web.moveTo(-0.14, 0.164);
  web.lineTo(0.106, 0.164);
  web.lineTo(0.14, 0.929);
  web.lineTo(0.103, 1.04);
  web.lineTo(0.02, 1.04);
  web.lineTo(0.005, 0.758);
  web.lineTo(-0.14, 0.164);
  const casting = new THREE.ExtrudeGeometry(web, {
    depth: 0.07,
    bevelSize: 0.01,
    bevelThickness: 0.012,
    bevelSegments: 3,
  });
  painted.add(chalk, casting.rotateY(Math.PI / 2).translate(x - 0.035, 0, z));
  const strap = (d: number, h: number): Point => [x - d * s, h, z - (h - 0.238) * 0.145];
  graphite.beam(carbon, strap(0.049, 0.212), strap(0.049, 0.75), 0.076, 0.021, 0.007);
  steel.beam(zinc, strap(0.058, 0.225), strap(0.058, 0.732), 0.054, 0.013, 0.005);
  for (const h of [0.232, 0.716]) {
    steel.rod(silver, strap(0.056, h), strap(0.072, h), 0.014, 10);
    graphite.rod(rubber, strap(0.071, h), strap(0.073, h), 0.006, 6);
  }
  const cap = (offset: number): Point => [s * 2.884, 1.068, z - 0.078 + offset];
  steel.box(zinc, [s * 2.847, 1.027, z - 0.078], 0.171, 0.081, 0.161, 0.026);
  graphite.rod(carbon, cap(-0.106), cap(0.106), 0.047, 24);
  steel.rod(zinc, cap(-0.083), cap(0.083), 0.055, 24);
  for (const sign of [-1, 1]) steel.rod(silver, cap(0.072 * sign), cap(0.088 * sign), 0.056, 24);
  for (const y of [0.29, 0.873]) {
    const depth = z - (y > 0.5 ? 0.073 : 0.036);
    const pin = (u: number): Point => [x - s * u, y, depth];
    graphite.rod(rubber, pin(0.052), pin(-0.111), 0.057);
    steel.rod(zinc, pin(0.057), pin(-0.123), 0.051);
    steel.rod(silver, pin(0.065), pin(0.056), 0.039, 24);
    graphite.rod(carbon, pin(0.067), pin(0.063), 0.017);
    steel.rod(zinc, pin(0.068), pin(0.066), 0.014, 8);
    graphite.rod(rubber, pin(0.069), pin(0.067), 0.009, 6);
  }
}

function railing(frame: DeckFrame, x: number, z: number, endX: number, endZ: number) {
  const { graphite, glass, lights, steel } = frame;
  const from = (y: number): Point => [x, y, z];
  const to = (y: number): Point => [endX, y, endZ];
  const width = Math.hypot(endX - x, endZ - z);
  const pane = new THREE.PlaneGeometry(width - 0.018, 0.848);
  pane.rotateY(Math.atan2(z - endZ, endX - x));
  glass.add(0xffffff, pane.translate((x + endX) / 2, 0.596, (z + endZ) / 2));
  graphite.beam(carbon, from(0.088), to(0.088), 0.136, 0.176, 0.016);
  steel.beam(zinc, from(0.171), to(0.171), 0.094, 0.044, 0.008);
  graphite.beam(rubber, from(0.193), to(0.193), 0.045, 0.017, 0.006);
  graphite.beam(carbon, from(1.006), to(1.006), 0.062, 0.046, 0.011);
  steel.rod(silver, from(1.068), to(1.068), 0.043, 28);
  lights.beam(tungsten, from(0.12), to(0.12), 0.146, 0.018);
}

function endPost(frame: DeckFrame, s: number, accent: number) {
  const { painted, graphite, steel, lights } = frame;
  const x = s * 2.136;
  graphite.box(carbon, [x, 0.093, -11.714], 0.29, 0.186, 0.34, 0.036);
  painted.box(chalk, [x, 0.603, -11.714], 0.194, 0.949, 0.214, 0.032);
  graphite.box(rubber, [x, 0.64, -11.607], 0.141, 0.786, 0.026, 0.012);
  steel.box(zinc, [x, 0.64, -11.586], 0.084, 0.718, 0.017, 0.008);
  lights.box(tungsten, [x, 0.631, -11.575], 0.041, 0.626, 0.017, 0.008);
  painted.box(accent, [x, 1.065, -11.714], 0.213, 0.154, 0.23, 0.036);
  steel.box(zinc, [x, 1.141, -11.714], 0.145, 0.018, 0.156, 0.009);
  lights.box(0xffd89a, [x, 1.152, -11.714], 0.104, 0.014, 0.069, 0.006);
  for (const h of [0.24, 0.952]) {
    steel.rod(silver, [s * 2.072, h, -11.7], [s * 2.016, h, -11.7], 0.037);
  }
  steel.rod(silver, [s * 2.027, 0.235, -11.7], [s * 2.027, 0.96, -11.7], 0.024);
  graphite.rod(rubber, [s * 2.027, 0.32, -11.7], [s * 2.027, 0.873, -11.7], 0.028);
  for (const y of [0.312, 0.881]) {
    steel.rod(zinc, [s * 2.027, y - 0.01, -11.7], [s * 2.027, y + 0.01, -11.7], 0.031);
  }
}

function windbreak(frame: DeckFrame, s: number, accent: number) {
  const { graphite, lights, painted } = frame;
  const x = s * 2.884;
  for (let j = 0; j < 7; j++) {
    const z = -1.88 - 1.5 * j;
    stanchion(frame, s, z + 0.078);
    if (j < 6) railing(frame, x, z, x, z - 1.5);
    if (j % 3 === 0) {
      graphite.box(carbon, [s * 2.75, 0.863, z], 0.092, 0.134, 0.17, 0.016);
      lights.box(0xe2b277, [s * 2.698, 0.863, z], 0.018, 0.046, 0.121);
      painted.box(accent, [s * 2.74, 0.292, z + 0.043], 0.04, 0.085, 0.155, 0.01);
    }
  }
  railing(frame, x, -10.88, s * 2.136, -11.714);
  endPost(frame, s, accent);
}

export function entrance(frame: DeckFrame, accent: number) {
  const { painted, graphite, steel, lights, doors } = frame;
  painted.box(chalk, [0, 1.56, -0.44], 5.86, 3.12, 1.79, 0.195);
  painted.box(accent, [0, 2.969, -1.344], 5.76, 0.235, 1.39, 0.079);
  graphite.box(carbon, [0, 2.832, -1.477], 5.48, 0.069, 0.969, 0.03);
  lights.box(0xffd9a4, [0, 2.79, -1.847], 4.61, 0.019, 0.051);
  graphite.box(carbon, [0, 2.59, -1.39], 3.28, 0.46, 0.13, 0.032);
  for (const x of [-1.53, 1.53])
    for (const y of [2.472, 2.708]) {
      graphite.rod(rubber, [x, y, -1.453], [x, y, -1.461], 0.024);
      steel.rod(silver, [x, y, -1.46], [x, y, -1.466], 0.017);
      graphite.rod(carbon, [x, y, -1.465], [x, y, -1.468], 0.006, 6);
    }
  graphite.box(rubber, [0, 1.195, -1.353], 2.48, 2.39, 0.161, 0.068);
  steel.box(silver, [0, 0.018, -1.5], 2.58, 0.036, 0.34, 0.012);
  for (const s of [-1, 1]) {
    const x = s * 0.574;
    painted.box(zinc, [x, 1.151, -1.438], 1.136, 2.275, 0.083, 0.028);
    graphite.box(rubber, [x, 1.423, -1.474], 1.009, 1.505, 0.068, 0.033);
    doors.box(0x142429, [x, 1.423, -1.486], 0.952, 1.45, 0.063, 0.03);
    steel.box(silver, [x, 0.232, -1.471], 1.06, 0.302, 0.044, 0.015);
    painted.box(accent, [x, 0.955, -1.518], 0.95, 0.06, 0.008, 0.002);
    steel.rod(silver, [s * 0.141, 0.941, -1.602], [s * 0.141, 1.622, -1.602], 0.025);
    graphite.rod(carbon, [s * 0.141, 1.046, -1.602], [s * 0.141, 1.513, -1.602], 0.027);
    for (const h of [1.043, 1.496]) {
      steel.rod(zinc, [s * 0.141, h, -1.602], [s * 0.141, h + 0.026, -1.602], 0.03);
      painted.rod(accent, [s * 0.141, h + 0.009, -1.602], [s * 0.141, h + 0.016, -1.602], 0.031);
    }
    for (const y of [0.952, 1.607]) {
      steel.rod(zinc, [s * 0.141, y, -1.506], [s * 0.141, y, -1.602], 0.021);
    }
    graphite.box(zinc, [s * 1.35, 1.181, -1.413], 0.126, 2.302, 0.211, 0.026);
    lights.box(tungsten, [s * 1.35, 1.23, -1.526], 0.031, 1.941, 0.019);
    graphite.box(rubber, [s * 2.041, 1.54, -1.343], 1.023, 1.394, 0.112, 0.043);
    doors.box(0x1b3644, [s * 2.041, 1.54, -1.354], 0.956, 1.325, 0.103, 0.044);
    graphite.box(zinc, [s * 2.041, 0.562, -1.361], 0.959, 0.377, 0.141, 0.024);
    for (let j = 0; j < 5; j++) {
      graphite.box(rubber, [s * 2.041, 0.44 + j * 0.06, -1.435], 0.812, 0.026, 0.015);
    }
    painted.box(accent, [s * 2.769, 1.281, -1.496], 0.286, 2.562, 0.745, 0.079);
    steel.beam(zinc, [s * 2.769, 2.08, -1.771], [s * 2.769, 2.936, -1.993], 0.132, 0.133);
  }
}

const frames = new WeakMap<ShipContext, { fittings: THREE.Group; exits: THREE.Group[] }>();

function fittings(ctx: ShipContext) {
  const group = new THREE.Group();
  const frame = deckFrame(ctx);
  const accent = accents[ctx.id];
  if (ctx.id === 'sky-gate') gallery(frame, accent);
  deckPortal(frame, ctx.id, accent);
  structure(frame, accent);
  windbreak(frame, 1, accent);
  windbreak(frame, -1, accent);
  entrance(frame, accent);
  deckHardware(frame, accent);
  touchPoints(frame.bake(group));
  return group;
}

export function createDeck(ctx: ShipContext, index: number): THREE.Group {
  let frame = frames.get(ctx);
  if (!frame) {
    frame = { fittings: fittings(ctx), exits: [] };
    frames.set(ctx, frame);
  }
  const cached = frame.exits[index];
  if (cached) return cached.clone();
  const group = frame.fittings.clone();
  group.userData['jumpShip'] = ctx.id;
  group.name = 'Jump deck ' + (index + 1);
  group.add(walkway(ctx, index));
  const sign = entranceSign(ctx, index);
  if (sign) group.add(sign);
  frame.exits[index] = group;
  return group.clone();
}
