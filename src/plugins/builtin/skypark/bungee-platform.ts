import { Group, MathUtils, Mesh } from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { padFace } from './bungee-wall';
import type { Fall } from './bungee-motion';
import { entranceSign } from './deck-surfaces';
import { addDeckReturn } from './deck-return';
import { createDeck } from './deck';
import { deckFrame, type DeckFrame } from './deck-frame';
import { deckHalf, deckLength, portal, rim, wall } from './bungee-bed';
import { apron } from './bungee-apron';
import { suspend } from './bungee-frame';
import { catchNet } from './bungee-guard';
import { trampoline } from './bungee-net';
import { equipment } from './bungee-surfaces';
import type { ShipContext } from './spec';

const white = 0xe2e4dc,
  alloy = 0x9ca8ab,
  zinc = 0x61717b;
const carbon = 0x24303a,
  foam = 0x334452,
  seal = 0x111c23;
const amber = 0xf19a32,
  sea = 0x73d6cc;

function launch(frame: DeckFrame, covers: DeckFrame['graphite'], accent: number) {
  const { painted, graphite, steel, lights } = frame;
  const depth = -wall;
  graphite.box(carbon, [0, -0.246, wall * 0.5], deckHalf * 2, 0.38, depth, 0.048);
  painted.box(white, [0, -0.363, wall * 0.5], deckHalf * 2 + 0.02, 0.136, depth - 0.09, 0.035);
  for (let i = 0; i < 8; i++) {
    const z = (-(i + 0.5) * depth) / 8;
    for (const sign of [-1, 1]) {
      const rail = sign * 2.33;
      graphite.box(seal, [rail, 0.001, z], 0.081, 0.008, 0.692, 0.004);
      steel.box(zinc, [rail, 0.003, z], 0.059, 0.007, 0.664, 0.003);
      lights.box(0xc98e53, [rail, 0.006, z], 0.026, 0.004, 0.567);
      for (const end of [-1, 1]) {
        const q = z + end * 0.292;
        for (const u of [1.195, 2.588]) {
          const x = sign * u;
          graphite.rod(seal, [x, -0.012, q], [x, 0.002, q], 0.024, 12);
          steel.rod(alloy, [x, -0.006, q], [x, 0.004, q], 0.019, 12);
          graphite.rod(seal, [x, 0.003, q], [x, 0.005, q], 0.008, 6);
        }
      }
    }
  }
  const lip = wall + 0.106;
  covers.box(accent, [0, -0.021, lip], 5.941, 0.067, 0.206, 0.017);
  covers.box(0x723920, [0, 0.004, wall + 0.223], 5.883, 0.009, 0.018, 0.004);
  steel.box(zinc, [0, -0.017, wall + 0.006], 5.985, 0.042, 0.022);
  for (const sign of [-1, 1]) {
    const x = sign * 2.865;
    for (let j = 0; j < 4; j++) {
      const z = wall + 0.232 + ((j + 0.5) * (depth - 0.236)) / 4;
      covers.box(accent, [x, -0.009, z], 0.177, 0.051, (depth - 0.236) / 4 - 0.017, 0.017);
    }
    for (const z of [-0.38, -1.85, -3.43]) {
      graphite.box(carbon, [x, 0.089, z], 0.203, 0.178, 0.242, 0.019);
      steel.box(zinc, [x, 0.582, z], 0.069, 0.943, 0.105, 0.014);
      steel.rod(alloy, [x - 0.058, 0.953, z], [x + 0.058, 0.953, z], 0.047, 12);
      for (const h of [0.42, 0.74])
        graphite.rod(carbon, [x, h, z - 0.09], [x, h, z + 0.09], 0.038, 10);
    }
    for (const h of [0.42, 0.74]) steel.rod(zinc, [x, h, -0.38], [x, h, -3.43], 0.023);
    steel.pipe(
      alloy,
      [
        [sign * 2.136, 1.067, 0.284],
        [x, 1.067, -0.271],
        [x, 1.067, -1.916],
        [x, 1.067, -3.41],
        [x, 1.054, -3.552],
        [x, 0.916, -3.616],
        [x, 0.813, -3.431],
      ],
      0.044,
    );
    graphite.rod(carbon, [x, 1.067, -2.332], [x, 1.067, -3.27], 0.053, 16);
    for (const z of [-2.446, -3.21])
      painted.rod(amber, [x, 1.067, z], [x, 1.067, z + 0.039], 0.055, 16);
    graphite.beam(carbon, [x, -0.331, wall], [sign * 2.3, -0.714, 0.791], 0.19, 0.264);
  }
}

function doorway({ graphite, painted, steel, lights, doors }: DeckFrame) {
  graphite.box(seal, [portal, rim + 2.629, wall + 0.247], 2.518, 0.68, 0.379, 0.051);
  graphite.box(carbon, [portal, rim - 0.132, wall + 1.272], 2.48, 0.26, 2.534, 0.034);
  painted.box(white, [portal, rim + 2.437, wall + 1.378], 2.46, 0.191, 2.434, 0.032);
  doors.box(0x14293b, [portal, rim + 1.14, wall + 2.48], 2.23, 2.39, 0.236, 0.023);
  lights.box(0xffdc9f, [portal, rim + 2.336, wall + 1.536], 1.16, 0.032, 0.284);
  for (const s of [-1, 1]) {
    const x = portal + s * 1.094;
    graphite.box(seal, [x, rim + 1.279, wall + 0.309], 0.271, 2.661, 0.178);
    painted.box(white, [x, rim + 1.18, wall + 1.36], 0.207, 2.36, 2.191, 0.026);
    graphite.box(carbon, [x, rim + 1.342, wall + 1.369], 0.22, 0.667, 1.849, 0.052);
    lights.box(sea, [x - s * 0.115, rim + 1.221, wall + 1.676], 0.024, 0.035, 1.269);
    steel.rod(
      alloy,
      [x - s * 0.163, rim + 0.949, wall + 0.537],
      [x - s * 0.163, rim + 0.949, wall + 2.37],
      0.04,
      16,
    );
    for (const z of [0.57, 2.29])
      steel.rod(zinc, [x - s * 0.163, rim + 0.949, wall + z], [x, rim + 0.949, wall + z], 0.028);
    painted.box(white, [portal + s * 0.847, rim + 1.11, wall + 2.364], 0.123, 2.22, 0.101, 0.019);
    lights.box(sea, [portal + s * 0.717, rim + 1.13, wall + 2.354], 0.035, 2.091, 0.044);
    painted.box(white, [portal + s * 1.078, rim + 1.18, wall + 0.009], 0.162, 2.36, 0.157, 0.024);
    const post = portal + s * 0.977;
    graphite.box(seal, [post, rim + 1.174, wall + 0.011], 0.083, 2.314, 0.143, 0.013);
    steel.box(zinc, [post, rim + 1.193, wall - 0.058], 0.066, 2.228, 0.025, 0.011);
    lights.box(sea, [post, rim + 1.217, wall - 0.07], 0.019, 2.067, 0.012);
    steel.box(zinc, [x, rim + 0.159, wall - 0.016], 0.171, 0.318, 0.134, 0.017);
    for (const h of [0.081, 0.247, 2.246]) {
      const depth = wall - (h < 0.3 ? 0.084 : 0.07);
      steel.rod(alloy, [x, rim + h, depth + 0.004], [x, rim + h, depth - 0.006], 0.021);
      graphite.rod(carbon, [x, rim + h, depth - 0.005], [x, rim + h, depth - 0.008], 0.008, 6);
    }
    for (const h of [0.481, 1.93]) {
      graphite.box(seal, [x, rim + h, wall - 0.06], 0.047, 0.083, 0.041, 0.014);
      steel.box(alloy, [x, rim + h, wall - 0.075], 0.035, 0.057, 0.021, 0.009);
    }
  }
  painted.box(white, [portal, rim + 2.425, wall + 0.001], 2.311, 0.166, 0.232, 0.026);
  lights.box(sea, [portal, rim + 2.34, wall - 0.05], 1.93, 0.048, 0.061);
  steel.box(alloy, [portal, rim - 0.03, wall + 0.048], 2.31, 0.058, 0.284, 0.009);
  for (const z of [0.036, 0.112])
    graphite.box(seal, [portal, rim - 0.003, wall + z], 1.93, 0.007, 0.023);
  graphite.box(carbon, [portal, rim + 2.397, wall - 0.112], 1.063, 0.089, 0.023, 0.011);
  steel.box(zinc, [portal, rim + 2.394, wall - 0.122], 0.828, 0.034, 0.009);
  lights.box(sea, [portal, rim + 2.395, wall - 0.127], 0.673, 0.012, 0.006);
}

function returnDoors(ctx: ShipContext, platform: Group, panels: DeckFrame) {
  const leaf = new Group();
  leaf.name = 'Skybound · exit leaf';
  const { painted, steel, doors } = panels;
  doors.box(0x244050, [0.477, 1.348, 0], 0.937, 1.944, 0.054, 0.016);
  painted.box(carbon, [0.479, 0.207, 0], 0.941, 0.408, 0.072, 0.017);
  steel.box(alloy, [0.477, 0.774, -0.034], 0.89, 0.043, 0.027, 0.012);
  steel.box(zinc, [0.048, 1.158, -0.023], 0.082, 2.292, 0.063, 0.009);
  painted.box(seal, [0.015, 1.151, -0.036], 0.021, 2.297, 0.046, 0.008);
  for (const y of [0.419, 2.238]) {
    painted.box(carbon, [0.509, y, -0.026], 0.876, 0.098, 0.034, 0.007);
    steel.box(zinc, [0.503, y, -0.039], 0.856, 0.052, 0.026, 0.011);
  }
  steel.box(zinc, [0.512, 0.217, -0.037], 0.831, 0.287, 0.022, 0.009);
  painted.box(carbon, [0.514, 0.233, -0.047], 0.616, 0.155, 0.013, 0.005);
  for (let i = 0; i < 4; i++)
    steel.box(alloy, [0.516, 0.178 + i * 0.035, -0.053], 0.596, 0.014, 0.016, 0.005);
  for (const x of [0.147, 0.865])
    for (const y of [0.128, 0.294]) {
      steel.rod(alloy, [x, y, -0.045], [x, y, -0.052], 0.015);
      painted.rod(seal, [x, y, -0.051], [x, y, -0.054], 0.006, 6);
    }
  for (const h of [0.938, 1.608]) {
    steel.rod(zinc, [0.813, h, -0.016], [0.813, h, -0.049], 0.043);
    steel.rod(alloy, [0.813, h, -0.045], [0.813, h, -0.077], 0.02);
  }
  steel.rod(alloy, [0.813, 0.922, -0.074], [0.813, 1.624, -0.074], 0.02);
  painted.rod(carbon, [0.813, 1.021, -0.074], [0.813, 1.516, -0.074], 0.024);
  for (const h of [1.016, 1.502])
    steel.rod(alloy, [0.813, h, -0.074], [0.813, h + 0.019, -0.074], 0.025);
  for (const h of [1.07, 1.31]) {
    painted.beam(sea, [0.126, h + 0.166, -0.039], [0.407, h, -0.039], 0.022, 0.056);
  }
  for (const batch of [painted, steel, doors]) batch.bake(ctx, leaf);
  leaf.position.set(portal, rim, wall + 0.18);
  const other = leaf.clone();
  other.scale.x = -1;
  platform.add(leaf, other);
  return (state: Fall) => {
    const p = state.position;
    const distance = Math.hypot((p.x - portal) * 1.28, Math.min(p.z - wall, 0));
    const open = state.phase === 'net' ? 1 - MathUtils.smoothstep(distance, 1.063, 2.973) : 0;
    leaf.position.x = portal + 0.976 * open;
    other.position.x = portal - 0.976 * open;
  };
}

function reboundPad(ctx: ShipContext, accent: number, finish: ReturnType<typeof equipment>) {
  const top = -0.296,
    bottom = rim * 0.75 + 0.012,
    thickness = 0.196;
  const pad = ctx.bag.track(new RoundedBoxGeometry(5.85, top - bottom, thickness, 1, 0.024));
  pad.translate(0, (top + bottom) / 2, padFace + thickness / 2);
  const mesh = new Mesh(pad, finish.padMaterial(accent));
  mesh.name = 'Skybound · rebound pad';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function reboundWall(frame: DeckFrame, covers: DeckFrame['graphite'], accent: number) {
  const { painted, graphite, steel, lights } = frame;
  const bottom = rim + 2.5,
    top = -0.376;
  graphite.box(seal, [0, (bottom + top) / 2, wall + 0.372], 6.24, top - bottom, 0.438, 0.042);
  for (const s of [-1, 1])
    graphite.box(seal, [s * 2.152, rim + 1.25, wall + 0.452], 1.938, 2.5, 0.317, 0.014);
  for (let j = 6; j < 8; j++) {
    const depth = -rim / 8;
    const y = -(j + 0.5) * depth;
    for (const s of [-1, 1]) {
      covers.box(
        j % 2 ? foam : 0x394c57,
        [s * 2.084, y, wall + 0.029],
        1.685,
        depth - 0.047,
        0.063,
        0.022,
      );
      painted.box(accent, [s * 2.756, y, wall - 0.001], 0.146, depth - 0.093, 0.019);
      painted.box(white, [s * 2.402, y + 0.462, wall - 0.001], 0.29, 0.057, 0.018);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * 3.13;
    steel.box(zinc, [x, rim / 2, wall + 0.211], 0.29, -rim, 0.417, 0.052);
    painted.box(white, [x, rim / 2, wall + 0.015], 0.281, -rim, 0.144, 0.03);
    for (let i = 0; i < 8; i++) {
      const y = ((i + 0.5) * rim) / 8;
      graphite.box(seal, [x, y, wall - 0.056], 0.121, 0.9, 0.034, 0.016);
      steel.box(zinc, [x, y, wall - 0.068], 0.089, 0.794, 0.029, 0.014);
      lights.box(amber, [x, y, wall - 0.081], 0.036, 0.651, 0.018);
      for (const h of [-0.375, 0.375])
        graphite.rod(carbon, [x, y + h, wall - 0.08], [x, y + h, wall - 0.085], 0.011, 6);
      if (i) steel.box(zinc, [x, (i * rim) / 8, wall - 0.024], 0.286, 0.037, 0.079, 0.007);
    }
    graphite.beam(carbon, [x, rim + 0.12, wall + 0.35], [s * 2.35, -1.24, 0.56], 0.29, 0.39, 0.037);
    steel.beam(zinc, [x, -4.82, wall + 0.35], [s * 2.35, -0.77, 0.56], 0.206, 0.236);
  }
  covers.box(accent, [0, -0.152, wall - 0.026], 5.967, 0.283, 0.068, 0.024);
  doorway(frame);
}

export function bungeePlatform(ctx: ShipContext) {
  const platform = new Group();
  platform.name = 'Skybound · cantilever';
  const base = createDeck(ctx, 0);
  base.getObjectByName('Club sign')?.removeFromParent();
  const sign = entranceSign(ctx, 0, 'SKYBOUND');
  if (sign) base.add(sign);
  addDeckReturn(ctx, base);
  base.position.z = deckLength;
  const frame = deckFrame(ctx);
  const panels = deckFrame(ctx);
  const covers = panels.graphite;
  const finish = equipment(ctx);
  const accent = { 'sky-gate': 0xe47632, corona: 0xe2a145, nadir: 0xd45d34 }[ctx.id];
  launch(frame, covers, accent);
  reboundWall(frame, covers, accent);
  platform.add(reboundPad(ctx, accent, finish));
  suspend(frame, covers, accent);
  const guard = catchNet(ctx, frame, covers, accent);
  finish.bake(platform, frame.painted, 'enamel');
  finish.bake(platform, frame.steel, 'steel');
  finish.bake(platform, frame.graphite, 'frame');
  finish.bake(platform, covers, 'padding');
  frame.lights.bake(ctx, platform, false);
  frame.doors.bake(ctx, platform);
  const doors = returnDoors(ctx, platform, panels);
  const { net, update } = trampoline(ctx);
  platform.add(base, net, guard.mesh, apron(ctx, finish.fabric));
  return {
    platform,
    update(state: Fall) {
      update(state.cloth);
      guard.update(state.position.x, state.position.y, state.position.z);
      doors(state);
    },
  };
}
