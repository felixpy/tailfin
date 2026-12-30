import { luggage } from './suite-luggage';
import { pull } from './suite-hardware';
import {
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  MathUtils,
  Vector2,
} from 'three/webgpu';
import { breakfastTable, floorLamp, sideTable, seatPlinth, type Suite } from './suite-plan';
import {
  Joinery,
  brass,
  iron,
  pearl,
  marble,
  fine,
  ebony,
  steel,
  tint,
  leather,
} from './suite-kit';
import { instrumentCase } from './suite-fieldcase';
import { trolley } from './suite-trolley';
import { recliner } from './suite-recliner';
import { spyglass } from './suite-scope';
import { cushion } from './suite-bench';
import { bower, specimen } from './suite-bower';
import { plant, pottingBench } from './suite-garden';
import { cup, teapot } from './suite-porcelain';

function readingLight(k: Joinery) {
  const [x, y, z] = floorLamp;
  k.disc(iron, [x, 0.04, z], 0.221, 0.08);
  k.disc(brass, [x, 0.105, z], 0.165, 0.053, true, 0.075);
  k.disc(brass, [x, 0.848, z], 0.022, 1.48);
  k.profile(
    brass,
    [x, 1.17, z],
    [
      [0.022, 0],
      [0.043, 0.046],
      [0.057, 0.093],
      [0.035, 0.147],
      [0.028, 0.286],
    ],
  );
  const shade = new CylinderGeometry(0.189, 0.282, 0.392, 144, 6);
  const p = shade.getAttribute('position'),
    uv = shade.getAttribute('uv');
  const thread = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const fold = Math.cos(36 * Math.atan2(p.getX(i), p.getZ(i)));
    const h = p.getY(i) / 0.196;
    const r = 1 + 0.012 * fold;
    p.setXYZ(i, p.getX(i) * r, p.getY(i), p.getZ(i) * r);
    thread[i] = (1 - 0.36 * h * h) * (0.92 + 0.15 * fold);
    uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 2.5);
  }
  shade.setAttribute('thread', new Float32BufferAttribute(thread, 1));
  shade.computeVertexNormals();
  k.add([0xffdfac, 0.82, 0, 2, 1.57], shade.translate(x, y, z));
  k.hoop(brass, [x, y - 0.196, z], 0.282, 0.006, true);
  k.hoop(brass, [x, y + 0.196, z], 0.189, 0.005, true);
  k.disc(brass, [x, y + 0.216, z], 0.019, 0.046);
}

function lampTable(k: Joinery, s: Suite) {
  const { x, z, radius } = sideTable;
  k.profile(
    iron,
    [x, 0, z],
    [
      [0, 0],
      [0.225, 0],
      [0.231, 0.008],
      [0.231, 0.019],
      [0.213, 0.025],
      [0.074, 0.043],
      [0.043, 0.072],
      [0.043, 0.5],
      [0.064, 0.525],
      [0.185, 0.553],
    ],
  );
  k.disc(s.trim, [x, 0.076, z], 0.045, 0.015);
  k.disc(s.wood, [x, 0.567, z], radius, 0.034);
  k.hoop(s.trim, [x, 0.584, z], 0.299, 0.006, true);
  k.disc(leather, [x, 0.585, z], 0.282, 0.003);
  cup(k, x - 0.054, 0.5865, z + 0.054, 0.31);
}

export function breakfast(k: Joinery, s: Suite) {
  const { x, z, radius } = breakfastTable;
  k.disc(iron, [x, 0.018, z], 0.321, 0.036);
  k.profile(
    brass,
    [x, 0.036, z],
    [
      [0.291, 0],
      [0.283, 0.013],
      [0.087, 0.056],
      [0.047, 0.213],
      [0.042, 0.506],
      [0.09, 0.599],
      [0.218, 0.648],
    ],
  );
  k.disc(s.wood, [x, 0.717, z], radius - 0.012, 0.074);
  k.hoop(brass, [x, 0.729, z], radius - 0.01, 0.01, true);
  const slab = new LatheGeometry(
    [
      new Vector2(0, 0),
      new Vector2(0.456, 0),
      new Vector2(0.458, 0.002),
      new Vector2(0.458, 0.009),
      ...Array.from({ length: 42 }, (_, i) => new Vector2(0.456 * (1 - i / 41), 0.011)),
    ],
    116,
  );
  const p = slab.getAttribute('position');
  const shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getZ(i);
    const d = Math.min(
      Math.hypot(u - 0.199, v - 0.178) - 0.052,
      Math.hypot(u + 0.231, v + 0.137) - 0.052,
      Math.hypot(u - 0.087, v + 0.086) - 0.066,
    );
    shade[i] =
      (0.45 + 0.55 * MathUtils.smoothstep(d, -0.006, 0.017)) *
      (0.835 + 0.165 * MathUtils.smoothstep(d, 0, 0.048));
  }
  slab.setAttribute('thread', new Float32BufferAttribute(shade, 1));
  k.add(fine(marble), slab.translate(x, breakfastTable.top - 0.011, z));
  cup(k, x + 0.199, breakfastTable.top, z + 0.178, 0.76);
  cup(k, x - 0.231, breakfastTable.top, z - 0.137, -2.26);
  teapot(k, [x + 0.087, breakfastTable.top, z - 0.086]);
}

export function seatDrawer(k: Joinery, s: Suite, i: number) {
  const x = -2.562 + i * 0.424;
  k.block(ebony, [x, 0.224, -2.246], [0.386, 0.311, 0.032], 0.013);
  k.block(s.wood, [x, 0.226, -2.221], [0.354, 0.294, 0.033], 0.009);
  pull(k, s, [x, 0.293, -2.2045], 0.149, '+z');
}

export function chaise(k: Joinery, s: Suite) {
  const { x, z, width, depth, radius } = seatPlinth;
  k.block(s.wood, [x, 0.224, z], [width, 0.448, depth], radius);
  k.block(s.wood, [-2.138, 0.662, -2.895], [1.332, 0.521, 0.03], 0.014, -0.173);
  cushion(k, s, false);
  cushion(k, s, true);
  for (let i = 0; i < 3; i++) seatDrawer(k, s, i);
}

function trunk(k: Joinery, s: Suite) {
  const x = 2.92,
    z = 2.209;
  k.block(s.wood, [x, 0.427, z], [0.79, 0.852, 1.527], 0.032);
  k.block(s.trim, [x, 0.8475, z], [0.799, 0.026, 1.539], 0.009);
  for (let i = 0; i < 4; i++) {
    const level = 0.142 + i * 0.192;
    k.block(tint(s.wood, 1.27), [2.508, level, z], [0.058, 0.183, 1.44], 0.017);
    for (const d of [-1, 1]) {
      pull(k, s, [2.479, level, z + d * 0.413], 0.179);
    }
  }
  luggage(k, s.id);
}

export function collection(k: Joinery, s: Suite) {
  chaise(k, s);
  trunk(k, s);
  if (s.id === 'corona') {
    breakfast(k, s);
    pottingBench(k);
    trolley(k);
    bower(k);
    specimen(k);
  } else if (s.id === 'nadir') {
    spyglass(k, s);
    instrumentCase(k);
    k.block(iron, [3.12, 0.434, -2.02], [0.44, 0.868, 1.555], 0.04);
    for (let i = 0; i < 8; i++)
      k.block(steel, [2.89, 0.23 + i * 0.063, -2.02], [0.056, 0.027, 1.321], 0.009);
    plant(k, [3.07, 0.868, -1.77], 0.443);
  } else {
    readingLight(k);
    lampTable(k, s);
    recliner(k, s);
    plant(k, [3.112, 0.866, 1.638], 0.494, pearl);
  }
}
