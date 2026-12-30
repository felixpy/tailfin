import { CylinderGeometry, Group, MathUtils } from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { deckFrame, type DeckFrame } from './deck-frame';
import { assemble, bands, colors } from './swing-metal';
import { deck, liftReach } from './swing-panel';
import { driveHead } from './swing-drive';
import { attachment, bankX, cableWidth, pivotY, radius, type SwingMotion } from './swing-motion';
import type { Point, ShipContext } from './spec';

const { ivory, carbon, blue, zinc, silver, shadow, honey } = colors;

function sill(f: DeckFrame, end: number) {
  const { painted: p, graphite: g, steel: s } = f;
  p.box(ivory, [end, -1.86, 0], 6.83, 2.2, 8.92, 0.341);
  g.box(carbon, [end, -2.91, 0], 5.22, 1.98, 6.4, 0.216);
  const face = (out: number, y: number, z: number): Point => [end + 3.415 + out, y, z];
  g.box(blue, face(0, -1.886, 0), 0.038, 1.438, 8.166, 0.016);
  for (const sign of [-1, 1]) {
    for (const [centre, length] of [
      [0.699, 1.38],
      [2.146, 1.354],
      [3.457, 1.212],
    ] as const) {
      const z = sign * centre;
      p.box(centre < 1 ? 0xcdd4d5 : ivory, face(0.014, -1.888, z), 0.056, 1.411, length, 0.023);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const y = -1.888 + 0.64 * a,
            v = z + b * (length / 2 - 0.064);
          s.rod(zinc, face(0.041, y, v), face(0.048, y, v), 0.018, 12);
          g.rod(blue, face(0.047, y, v), face(0.049, y, v), 0.008, 6);
        }
    }
    const flank = (z: number, y: number, out: number): Point => [end + z, y, sign * (4.46 + out)];
    g.box(blue, flank(0, -1.892, 0), 5.98, 1.37, 0.042, 0.017);
    for (const z of [-1.486, 1.486]) {
      p.box(ivory, flank(z, -1.891, 0.022), 2.951, 1.347, 0.075, 0.034);
      const hatch = z * 1.28;
      g.box(shadow, flank(hatch, -1.741, 0.059), 1.547, 0.438, 0.029, 0.011);
      for (let i = 0; i < 4; i++)
        s.box(zinc, flank(hatch, -1.908 + 0.108 * i, 0.075), 1.411, 0.029, 0.063);
      for (const offset of [-1.342, 1.342])
        s.rod(zinc, flank(z + offset, -2.389, 0.052), flank(z + offset, -2.389, 0.077), 0.038, 8);
    }
    const track = 1.426 * sign;
    s.box(zinc, face(0.05, -1.898, track), 0.123, 1.534, 0.082, 0.025);
    g.box(carbon, face(0.111, -1.898, track), 0.031, 1.115, 0.039, 0.012);
    for (const y of [-1.345, -2.432]) {
      g.box(blue, face(0.08, y, track), 0.128, 0.151, 0.161, 0.024);
      s.rod(silver, face(0.133, y, track), face(0.162, y, track), 0.037, 8);
    }
    const grip = 0.234 * sign;
    g.box(blue, face(0.044, -2.184, grip), 0.022, 0.103, 0.263, 0.01);
    s.box(zinc, face(0.053, -2.158, grip), 0.018, 0.033, 0.204, 0.008);
    g.box(shadow, face(0.04, -1.59, 3.446 * sign), 0.034, 0.295, 0.627, 0.016);
    for (let i = 0; i < 4; i++) {
      const y = -1.681 + 0.062 * i;
      s.beam(zinc, face(0.069, y, 3.183 * sign), face(0.069, y, 3.71 * sign), 0.052, 0.015, 0.004);
    }
  }
}

function cantilever(f: DeckFrame, ctx: ShipContext, reach: number) {
  const { painted: p, graphite: g, lights: l, steel: s } = f;
  const band = bands[ctx.id];
  const sillX = -bankX - 5.1;
  const root = -reach - 4;
  const socket = root + 6;
  g.box(carbon, [(root + sillX) / 2, -2.11, 0], sillX - root, 2.84, 6.6, 0.43);
  const girderLength = sillX - 3.415 - root;
  const middle = root + girderLength / 2;
  for (const side of [-1, 1]) {
    const z = side * 3.297;
    g.box(blue, [middle, -2.071, z], girderLength, 1.787, 0.069, 0.026);
    s.box(zinc, [middle, -1.28, z], girderLength, 0.113, 0.094, 0.021);
    g.box(carbon, [middle, -1.457, z], girderLength, 0.235, 0.101, 0.022);
    for (let bay = 0; bay < 5; bay++) {
      const x = root + (girderLength * (bay + 0.5)) / 5;
      g.box(carbon, [x, -2.368, z], girderLength / 5 - 0.266, 0.608, 0.106, 0.042);
      s.box(zinc, [x, -2.372, z], girderLength / 5 - 0.549, 0.101, 0.119, 0.024);
      if (bay) s.box(zinc, [x - girderLength / 10, -2.065, z], 0.122, 1.794, 0.166, 0.031);
    }
  }
  p.box(ivory, [socket, -2.45, 6.55], 12, 5.48, 19.3, 0.82);
  const baseY = 5.24;
  g.box(blue, [socket + 3.91, -0.27, 11.36], 6.72, 8.8, 9.44, 0.6);
  p.box(0xc2cace, [socket + 3.83, 2.48, 11.36], 7.05, 3.67, 8.93, 0.47);
  for (const side of [-1, 1]) {
    s.rod(
      zinc,
      [socket + 4, 1.64, 11.36 + side * 4.18],
      [socket + 4, 1.64, 11.36 + side * 4.84],
      1.37,
      40,
    );
    g.rod(
      carbon,
      [socket + 4, 1.64, 11.36 + side * 4.8],
      [socket + 4, 1.64, 11.36 + side * 4.91],
      1.04,
      40,
    );
    p.rod(
      band,
      [socket + 4, 1.64, 11.36 + side * 4.9],
      [socket + 4, 1.64, 11.36 + side * 4.96],
      0.72,
      32,
    );
  }
  sill(f, sillX);

  const span = 1.18 - socket;
  const at = (t: number): Point => [
    socket + span * t,
    MathUtils.lerp(baseY, pivotY + 2.6, t),
    MathUtils.lerp(11.36, 3.6, t),
  ];
  const section = (start: number, end: number) => {
    const run = span * (end - start);
    const shell = new RoundedBoxGeometry(run, 6.1, 8.35, 3, 0.85);
    const pos = shell.getAttribute('position');
    const normals = shell.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getX(i) + run / 2) / span + start;
      const [x, y, z] = at(t);
      const h = pos.getY(i),
        w = pos.getZ(i);
      pos.setXYZ(i, x, y + h * (1 - 0.645 * t), z + w * (1 - 0.632 * t));
      const ny = normals.getY(i) / (1 - 0.645 * t),
        nz = normals.getZ(i) / (1 - 0.632 * t);
      const nx =
        normals.getX(i) -
        ((pivotY + 2.6 - baseY - 0.645 * h) * ny - (7.76 + 0.632 * w) * nz) / span;
      const length = Math.hypot(nx, ny, nz);
      normals.setXYZ(i, nx / length, ny / length, nz / length);
    }
    p.add(0xc2cace, shell);
    const sidePoint = (t: number, side: number, dy: number, depth: number): Point => {
      const [x, y, z] = at(t);
      return [x, y + dy * (1 - 0.645 * t), z + side * (4.175 * (1 - 0.632 * t) + depth)];
    };
    const mid = (start + end) / 2;
    for (const side of [-1, 1]) {
      const near = start + 0.86 / span;
      const far = end - 0.86 / span;
      const edge = (t: number, dy: number, depth = 0.012) => sidePoint(t, side, dy, depth);
      g.beam(blue, edge(near, 0.12), edge(far, 0.12), 0.118, 1.71 * (1 - 0.645 * mid), 0.041);
      g.beam(
        shadow,
        edge(near, 0.12, 0.071),
        edge(far, 0.12, 0.071),
        0.025,
        0.437 * (1 - 0.645 * mid),
      );
      s.beam(zinc, edge(near, 0.88, 0.071), edge(far, 0.88, 0.071), 0.061, 0.127, 0.023);
      p.beam(band, edge(near, -0.641, 0.082), edge(far, -0.641, 0.082), 0.031, 0.079);
      const bays = Math.ceil(run / 12);
      for (let i = 0; i < bays; i++) {
        const a = MathUtils.lerp(near, far, i / bays) + 0.13 / span;
        const b = MathUtils.lerp(near, far, (i + 1) / bays) - 0.13 / span;
        g.beam(
          0x4b5a63,
          edge(a, 0.12, 0.091),
          edge(b, 0.12, 0.091),
          0.031,
          0.19 * (1 - 0.645 * mid),
        );
        if (i === 0 || i === bays - 1)
          l.beam(honey, edge(a, 0.12, 0.108), edge(a + 0.906 / span, 0.12, 0.108), 0.019, 0.045);
      }
    }
  };
  const joints = [0, 0.04, 0.131, 0.245, 0.346, 0.45, 0.553, 0.655, 0.759, 0.86, 0.978, 1];
  for (let i = 0; i < joints.length - 1; i++) section(joints[i]!, joints[i + 1]!);
  for (const t of joints.slice(1, -1)) {
    const width = 8.35 * (1 - 0.632 * t);
    const height = 6.1 * (1 - 0.645 * t);
    const [x, y, z] = at(t);
    g.box(blue, [x, y, z], 1.74, height + 0.45, width + 0.48, 0.24);
    s.box(zinc, [x - 0.52, y, z], 0.22, height + 0.54, width + 0.54, 0.088);
    p.box(band, [x + 0.29, y, z], 0.23, height + 0.58, width + 0.58, 0.104);
    for (const sign of [-1, 1]) {
      const depth = z + sign * (width * 0.5 + 0.25);
      for (const dy of [-0.28, 0.28]) {
        const station = y + dy * height;
        s.rod(
          zinc,
          [x - 0.093, station, depth - 0.05 * sign],
          [x - 0.093, station, depth + 0.029 * sign],
          0.13,
          12,
        );
        g.rod(
          carbon,
          [x - 0.093, station, depth + 0.028 * sign],
          [x - 0.093, station, depth + 0.043 * sign],
          0.07,
          6,
        );
      }
    }
    l.box(honey, [x - 0.49, y - height / 2 - 0.21, z], 0.32, 0.14, width * 0.44, 0.056);
  }
  g.box(blue, [0, pivotY + 2.35, 1.94], 2.59, 2.42, 6.35, 0.4);
  p.box(ivory, [0, pivotY + 2.5, -0.26], 2.68, 2.2, 2.44, 0.31);
  l.box(0xef3825, [0, pivotY + 3.64, -0.29], 0.32, 0.21, 0.32, 0.079);
}

function suspension(ctx: ShipContext, reach: number) {
  const f = deckFrame(ctx);
  const { painted: p, graphite: g, steel: s } = f;
  cantilever(f, ctx, reach);
  for (const sign of [-1, 1]) {
    const z = sign * 0.733;
    p.box(ivory, [0, pivotY + 0.61, z], 1.96, 1.826, 0.402, 0.152);
    g.rod(carbon, [0, pivotY, 0.88 * sign], [0, pivotY, 1.19 * sign], 0.82, 36);
    s.rod(silver, [0, pivotY, 1.17 * sign], [0, pivotY, 1.24 * sign], 0.621, 32);
    p.rod(bands[ctx.id], [0, pivotY, 1.21 * sign], [0, pivotY, 1.27 * sign], 0.491, 28);
  }
  g.box(blue, [0, pivotY + 1.09, 0], 1.57, 0.831, 1.467, 0.127);
  return assemble(ctx, 'Swing · cantilever', f, 'lights');
}

function tether(ctx: ShipContext) {
  const f = deckFrame(ctx);
  const { steel: s, graphite: g } = f;
  const start = 0.75;
  const jacket = new CylinderGeometry(cableWidth / 2, cableWidth / 2, radius - start, 16, 1, true)
    .scale(4, 1, 1)
    .translate(0, (radius + start) / 2, 0);
  s.add(zinc, jacket);
  g.add(
    blue,
    new CylinderGeometry(cableWidth / 2, 0.008, start - 0.555, 16, 1, true)
      .scale(4, 1, 1)
      .translate(0, (start + 0.555) / 2, 0),
  );
  driveHead(f, bands[ctx.id]);
  g.rod(blue, [0, radius - 1.714, 0], [0, radius, 0], 0.241, 22);
  s.rod(zinc, [0, radius - 2.08, 0], [0, radius - 1.71, 0], 0.171, 22);
  g.rod(carbon, [0, radius, -0.58], [0, radius, 0.58], 0.49, 32);
  return assemble(ctx, 'Swing · main line', f);
}

function landing(ctx: ShipContext) {
  const { group, bridge, latch, pins } = deck(ctx, bands[ctx.id]);
  group.position.x = -bankX;
  group.rotation.y = -Math.PI / 2;
  group.name = 'Swing · west dock';
  function move(ride: SwingMotion) {
    const a = ride.state;
    const stow = 1 - a.bridge;
    const lift = MathUtils.smootherstep(stow, 0, 0.22);
    const slide = MathUtils.smoothstep(stow, 0.22, 1);
    bridge.position.set(0, -lift * 0.176, slide * 2.394);
    const liftHead = MathUtils.smootherstep(a.freeTime, 0, 0.72);
    latch.position.set(0, attachment + 0.917 * liftHead, 0);
    for (const pin of pins)
      pin.position.x = Math.sign(pin.position.x) * (0.095 + 0.034 * (1 - a.latch));
  }
  return { group, move };
}

export function swingRig(ctx: ShipContext) {
  const reach = bankX + liftReach;
  const frame = new Group();
  frame.name = 'Swing · canyon';
  frame.position.z = -reach;
  frame.rotation.y = Math.PI / 2;
  const dock = landing(ctx);
  const line = tether(ctx);
  frame.add(suspension(ctx, reach), dock.group, line);
  function update(ride: SwingMotion) {
    dock.move(ride);
    line.position.set(ride.x, attachment - ride.drop, 0);
    line.rotation.z = ride.angle;
  }
  return { frame, update };
}
