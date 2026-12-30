import { TorusGeometry } from 'three/webgpu';
import { chartStack, windowCase, type Suite } from './suite-plan';
import { pull } from './suite-hardware';
import {
  Joinery,
  type Pt,
  type Stock,
  brass,
  enamel,
  iron,
  charcoal,
  garnet,
  warm,
  ebony,
  pearl,
  tint,
} from './suite-kit';

function instrument(k: Joinery) {
  const x = -3.04,
    z = -1.945,
    h = 1.358;
  k.profile(
    ebony,
    [x, 0.914, z],
    [
      [0, 0],
      [0.181, 0],
      [0.183, 0.021],
      [0.169, 0.036],
      [0.122, 0.041],
      [0, 0.041],
    ],
  );
  k.profile(
    brass,
    [x, 0.955, z],
    [
      [0.132, 0],
      [0.125, 0.013],
      [0.063, 0.021],
      [0.038, 0.051],
      [0.036, 0.116],
      [0.06, 0.134],
      [0, 0.134],
    ],
  );
  k.hoop(iron, [x, 1.022, z], 0.037, 0.006, true);
  const yaw = 0.78;
  function ring(paint: Stock, r: number, width: number, angle: number, azimuth = yaw) {
    const rim = new TorusGeometry(r, width, 10, 80).rotateX(angle).rotateY(azimuth);
    k.add(paint, rim.translate(x, h, z));
  }
  const hinge = -0.53;
  const at = (t: number, r: number): Pt => [
    x + Math.cos(t) * Math.cos(yaw) * r,
    h + Math.sin(t) * r,
    z - Math.cos(t) * Math.sin(yaw) * r,
  ];
  ring(brass, 0.278, 0.012, 0);
  ring(iron, 0.258, 0.008, 0);
  ring(brass, 0.235, 0.008, Math.PI / 2 + hinge);
  ring(brass, 0.212, 0.007, Math.PI / 2, 0);
  ring(brass, 0.18, 0.005, -0.17, yaw + Math.PI / 2);
  k.pin(iron, at(hinge, -0.31), at(hinge, 0.31), 0.007);
  for (const sign of [-1, 1]) {
    k.bead(brass, at(hinge, sign * 0.303), [0.023, 0.023, 0.023]);
    k.pin(brass, at(hinge, sign * 0.15), at(hinge, sign * 0.276), 0.012);
  }
  for (let i = 0; i < 72; i++) {
    const t = (i * Math.PI) / 36;
    k.pin(
      i % 6 ? brass : garnet,
      at(t, i % 6 ? 0.258 : 0.244),
      at(t, 0.28),
      i % 6 ? 0.0024 : 0.004,
      6,
    );
  }
  k.bead(enamel, [x, h, z], [0.099, 0.099, 0.099]);
  for (const angle of [0, Math.PI / 2, -0.56]) ring(brass, 0.099, 0.0028, angle, yaw + 0.92);
  k.bead(garnet, [x + 0.212, h, z], [0.023, 0.023, 0.023]);
  k.bead(brass, [x, h + 0.297, z], [0.019, 0.018, 0.019]);
}

export const chartDrawers = {
  z: windowCase.centre,
  ...chartStack,
  labels: ['OPTICS', 'LOG BOOKS', 'STAR CHARTS', 'SEXTANTS', 'EPHEMERIDES', 'SURVEY MAPS'],
};

export function chartDrawer(k: Joinery, s: Suite, i: number) {
  const z = chartDrawers.z;
  const y = chartDrawers.first + chartDrawers.pitch * i;
  k.block(tint(s.wood, 1.3), [-2.866, y, z], [0.055, 0.107, windowCase.span], 0.008);
  k.block(brass, [-2.836, y, z], [0.008, 0.054, 0.142], 0.003);
  k.block(pearl, [-2.831, y, z], [0.003, 0.032, 0.119]);
  for (const side of [-1, 1])
    k.pin(iron, [-2.833, y, z + side * 0.066], [-2.8305, y, z + side * 0.066], 0.0025, 8);
  for (const side of [-1, 1])
    pull(k, s, [chartStack.front, y, z + side * chartStack.offset], 0.162, '+x');
}

export function surveyCabinet(k: Joinery, s: Suite) {
  const z = -1.799;
  k.block(charcoal, [-3.122, 0.075, z], [0.418, 0.15, 1.561], 0.025);
  k.block(iron, [-3.119, 0.49, z], [0.458, 0.769, 1.714], 0.028);
  k.block(s.wood, [-3.1, 0.886, z], [0.517, 0.056, 1.749], 0.016);
  k.block(brass, [-2.841, 0.894, z], [0.006, 0.011, 1.719], 0.002);
  for (let i = 0; i < chartDrawers.labels.length; i++) {
    chartDrawer(k, s, i);
  }
  k.block(s.wood, [-2.868, 0.49, windowCase.blind], [0.049, 0.708, 0.537], 0.008);
  k.block(brass, [-2.844, 0.49, -2.103], [0.006, 0.707, 0.005], 0.002);
  for (const d of [-1, 1]) {
    const p = z + d * 0.849;
    k.block(s.wood, [-3.318, 1.476, p], [0.055, 1.125, 0.045], 0.007);
    k.block(iron, [-3.171, 2.067, p], [0.334, 0.062, 0.053], 0.01);
  }
  k.block(iron, [-3.115, 2.102, z], [0.4, 0.04, 1.798], 0.011);
  k.block(warm, [-2.967, 2.073, z], [0.037, 0.018, 1.52], 0.004);
  instrument(k);
  for (let i = 0; i < 3; i++) {
    const a = -1.194 - i * 0.101,
      tip = 1.186 + 0.103 * Math.sin(i * 1.94);
    k.disc(iron, [-3.11, (tip + 0.914) / 2, a], 0.047, tip - 0.914);
    k.disc(s.trim, [-3.11, tip - 0.039, a], 0.048, 0.026);
    k.disc(brass, [-3.11, tip + 0.004, a], 0.049, 0.012);
  }
  k.block(ebony, [-3.11, 0.948, -1.295], [0.157, 0.068, 0.341], 0.015);
}
