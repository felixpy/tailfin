import * as THREE from 'three/webgpu';
import { box, disc, frame, identity, rail, type Finishes } from './cockpit-hardware';
import { wallSection } from './bridge-shell-wall';
import type { ShipContext, ShipId } from './spec';

type Lamp = THREE.MeshStandardMaterial;

function diffuser(ctx: ShipContext, m: Finishes) {
  if (ctx.id === 'corona') return m.lamp;
  const glass = ctx.bag.track(m.lamp.clone());
  glass.color.set(identity[ctx.id].lamp);
  glass.emissive.copy(glass.color).lerp(new THREE.Color(0xffad66), 0.51);
  glass.emissiveIntensity = 1.73;
  return glass;
}

function trough(
  p: THREE.Group,
  m: Finishes,
  light: Lamp,
  z: number,
  x: number,
  run: number,
  double: boolean,
) {
  const section = frame(p, [x, 0, z]);
  const w = double ? 307 : 214;
  box(section, m.rubber, [0, 1879, 0], [w + 82, 129, run]);
  box(section, m.fascia, [0, 1819, 0], [w + 43, 114, run - 21], 8);
  box(section, m.liner, [0, 1769, 0], [w, 43, run - 90], 7);
  box(section, m.satin, [0, 1749, 0], [w - 53, 18, run - 134]);
  box(section, m.carbon, [0, 1741, 0], [w - 79, 19, run - 147]);
  const lines = double ? [-54, 54] : [0];
  for (const u of lines) {
    box(section, light, [u, 1736, 0], [double ? 75 : 86, 27, run - 191], 8);
    for (const side of [-1, 1]) {
      box(section, m.fascia, [u, 1731, side * (run / 2 - 102)], [96, 38, 46]);
    }
  }
  for (let cell = -3; cell <= 3; cell++) {
    box(section, m.fascia, [0, 1726, cell * 177], [double ? 198 : 103, 12, 8], 2);
  }
  for (const side of [-1, 1]) {
    box(section, m.edge, [side * (w / 2 + 5), 1760, 0], [18, 23, run - 75]);
    box(section, m.accent, [side * (w / 2 + 20), 1781, run * 0.323], [14, 37, 127]);
  }
}

function sensor(p: THREE.Group, m: Finishes, light: Lamp, x: number, z: number) {
  const fitting = frame(p, [x, 1829, z], Math.PI / 2);
  disc(fitting, m.rubber, [0, 0, 0], 116, 27, 20);
  disc(fitting, m.satin, [0, 0, 19], 105, 21, 20, 94);
  disc(fitting, m.liner, [0, 0, 32], 83, 21, 18);
  disc(fitting, light, [0, 0, 37], 61, 19, 18, 54);
  disc(fitting, m.carbon, [0, 0, 54], 37, 27, 12, 30);
  for (const u of [-44, 44]) box(fitting, m.liner, [u, 0, 52], [11, 138, 15]);
}

function crown(p: THREE.Group, m: Finishes, id: ShipId, light: Lamp, z: number, j: number) {
  const bay = frame(p, [0, 0, z]);
  box(bay, m.liner, [0, 1907, 0], [2250, 93, 1636]);
  box(bay, m.carbon, [0, 1872, 0], [1647, 89, 1588], 9);
  box(bay, m.rubber, [0, 1825, 0], [1354, 33, 1372]);
  for (const s of [-1, 1]) {
    box(bay, m.fascia, [s * 921, 1849, 0], [213, 93, 1573]);
    box(bay, m.satin, [s * 995, 1806, 0], [12, 25, 1487]);
    for (const v of [-1, 1]) {
      box(bay, m.liner, [s * 929, 1801, v * 514], [201, 66, 99]);
      box(bay, m.accent, [s * 929, 1769, v * 514], [101, 16, 26]);
    }
  }
  if (j === 3) {
    for (let k = -2; k <= 2; k++) {
      const x = k * 215;
      disc(bay, k % 2 ? m.fascia : m.carbon, [x, 1843, 0], k % 2 ? 70 : 88, 1398, 12);
    }
    for (const t of [-1, 1]) {
      box(bay, m.liner, [0, 1757, t * 481], [1438, 61, 92]);
      box(bay, m.edge, [0, 1728, t * 481], [1350, 17, 39]);
      for (const h of [-627, 627])
        disc(bay, m.rubber, [h, 1716, t * 481], 17, 14, 6).rotation.x = Math.PI / 2;
    }
  } else {
    for (const t of [-1, 1]) {
      box(bay, m.fascia, [0, 1837, t * 338], [1308, 78, 638], 8);
      box(bay, m.carbon, [0, 1793, t * 338], [852, 29, 381]);
      box(bay, m.rubber, [0, 1776, t * 338], [773, 13, 292]);
      for (let i = -4; i <= 4; i++) {
        box(bay, m.fascia, [0, 1762, t * 338 + i * 31], [747, 42, 13]).rotation.x = 0.42;
      }
      for (const d of [-1, 1]) {
        box(bay, m.satin, [d * 345, 1748, t * 338], [14, 28, 311]);
        box(bay, m.liner, [d * 532, 1794, t * 338], [76, 23, 249]);
        box(bay, m.edge, [d * 532, 1779, t * 338], [36, 19, 157]);
      }
    }
  }
  for (const s of [-1, 1]) {
    trough(bay, m, light, 0, s * 1550, 1645, id !== 'nadir');
    trough(bay, m, light, 0, s * 4010, 1645, id === 'nadir');
    box(bay, m.liner, [s * 2780, 1913, 0], [1951, 84, 1643]);
    box(bay, m.fascia, [s * 2780, 1884, 0], [1893, 92, 1580], 9);
    box(bay, m.carbon, [s * 2766, 1840, 0], [1663, 23, 1438]);
    for (const v of [-1, 1]) {
      box(bay, m.fascia, [s * 2766, 1832, 355 * v], [1627, 37, 682]);
      box(bay, m.liner, [s * 3305, 1814, v * 355], [302, 16, 43]);
      box(bay, m.edge, [s * 3305, 1803, v * 355], [181, 16, 19]);
    }
    if (j % 2 === 1) sensor(bay, m, light, 2395 * s, -367);
    box(bay, m.carbon, [s * 4667, 1880, 0], [807, 126, 1640]);
    box(bay, m.liner, [s * 4607, 1821, 0], [311, 55, 1500]);
    for (const i of [-1, 0, 1])
      disc(
        bay,
        i === 1 ? m.satin : i === -1 ? m.red : m.fascia,
        [s * (4607 + i * 87), 1797, 0],
        32,
        1635,
        10,
      );
    for (const t of [-1, 1]) {
      box(bay, m.fascia, [s * 4607, 1771, 435 * t], [338, 66, 62]);
      box(bay, m.satin, [s * 4607, 1736, 435 * t], [309, 12, 30]);
    }
  }
}

function shoulder(body: THREE.Group, m: Finishes, s: number, light: Lamp, id: ShipId) {
  const p = frame(body, [s * 5950, 0, 0]);
  const length = 7154;
  box(p, m.carbon, [-s * 273, 1722, -1293], [535, 436, length]);
  const duct = frame(p, [-s * 507, 1688, -1293], 0, 0, -s * 0.59);
  box(duct, m.liner, [0, 0, 0], [631, 171, length]);
  box(duct, m.fascia, [0, -63, 0], [537, 96, length]);
  box(duct, m.carbon, [0, -107, 0], [395, 42, length]);
  for (const d of [-1, 1]) box(duct, m.satin, [217 * d, -114, 0], [18, 19, length]);
  for (let j = 0; j < 4; j++) {
    const z = -2649 + j * 1760;
    box(duct, m.rubber, [0, -129, z], [312, 18, 1511]);
    if (j === 3 || id === 'corona') {
      for (let i = -9; i <= 9; i++)
        box(duct, m.fascia, [0, -141, z + 75 * i], [291, 62, 39]).rotation.x = 0.41;
    } else {
      box(duct, m.edge, [0, -149, z], [255, 42, 1396]);
      box(duct, m.liner, [0, -164, z], [199, 34, 1372]);
      box(duct, light, [0, -178, z], [87, 24, 1298], 7);
    }
  }
  for (const z of [-4774, -3061, -1301, 459, 2207]) {
    const joint = frame(p, [0, 0, z]);
    rail(joint, m.liner, [-s * 198, 1353, 0], [-s * 784, 1840, 0], 172, 149, 7);
    rail(joint, m.fascia, [-s * 249, 1334, 0], [-s * 807, 1801, 0], 111, 126);
    rail(joint, m.accent, [-s * 325, 1330, 0], [-s * 462, 1433, 0], 25, 92);
    box(joint, m.carbon, [-s * 246, 1347, 0], [154, 208, 203], 8);
    box(joint, m.edge, [-s * 284, 1297, 0], [100, 47, 177]);
  }
}

export function shell(ctx: ShipContext, body: THREE.Group, m: Finishes): Lamp {
  const light = diffuser(ctx, m);
  box(body, m.rubber, [0, 1990, -1615], [11900, 100, 7850]);
  box(body, m.liner, [0, 1902, -5210], [11880, 96, 660]);
  box(body, m.carbon, [0, 1840, -5013], [11840, 82, 227]);
  for (const s of [-1, 1]) {
    box(body, m.fascia, [s * 2924, 1838, -5283], [5578, 65, 404]);
    box(body, m.satin, [s * 2924, 1802, -5113], [5486, 14, 19]);
    wallSection(body, m, ctx.id, s);
    shoulder(body, m, s, light, ctx.id);
  }
  for (const z of [-4795, -3061, -1301, 459, 2221]) {
    box(body, m.liner, [0, 1850, z], [10466, 187, 115]);
    box(body, m.carbon, [0, 1759, z], [10496, 81, 88]);
    for (const s of [-1, 1]) {
      box(body, m.edge, [s * 2703, 1717, z], [2047, 15, 26]);
      box(body, m.fascia, [s * 951, 1752, z], [483, 124, 163], 8);
      box(body, m.accent, [s * 951, 1687, z], [305, 11, 53]);
    }
  }
  for (let i = 0; i < 4; i++) crown(body, m, ctx.id, light, -3941 + 1760 * i, i);
  return light;
}
