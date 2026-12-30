import { ExtrudeGeometry, Shape } from 'three/webgpu';
import {
  Kit,
  lathed,
  ink,
  shell,
  walnut,
  oak,
  carbon,
  steel,
  brass,
  light,
  ready,
  type Stock,
} from './promenade-furniture-kit';
import { callTile, directionTile, numberTile } from './promenade-doors-art';
import { liftBank } from './promenade-layout';

const cabinLeaf: Stock = [0x966549, 0.38, 0.022, 1];
const bronze: Stock = [0x94816d, 0.34, 0.62];

export function cabin(b: Kit) {
  b.block(ink, [-0.136, 1.38, 0.052], [2.044, 2.76, 0.056]);
  b.block(cabinLeaf, [0, 1.118, 0.094], [1.095, 2.214, 0.032]);
  b.block(walnut, [0.351, 1.126, 0.112], [0.014, 2.189, 0.006]);
  b.block(steel, [0, 0.112, 0.116], [1.081, 0.18, 0.012]);
  b.block(ink, [0, 0.01, 0.139], [1.126, 0.02, 0.128]);
  b.block(brass, [0, 0.021, 0.174], [1.089, 0.004, 0.011]);
  for (const s of [-1, 1]) {
    b.block(carbon, [0.589 * s, 1.14, 0.14], [0.066, 2.28, 0.151]);
    b.block(brass, [0.572 * s, 1.134, 0.217], [0.014, 2.268, 0.011]);
  }
  b.block(carbon, [0, 2.282, 0.14], [1.125, 0.098, 0.151]);
  b.block(oak, [-0.884, 1.358, 0.132], [0.487, 2.716, 0.117]);
  b.block(oak, [0.746, 1.358, 0.132], [0.199, 2.716, 0.117]);
  b.block(oak, [0, 2.531, 0.13], [1.257, 0.37, 0.12]);
  b.block(shell, [-0.14, 2.769, 0.159], [2.09, 0.162, 0.261], 0.028);
  b.block(carbon, [-0.14, 2.69, 0.25], [1.98, 0.036, 0.129]);
  b.block(light, [-0.14, 2.671, 0.258], [1.88, 0.007, 0.046]);
  for (const [x, w] of [
    [-0.884, 0.487],
    [0.746, 0.199],
  ] as const) {
    b.block(carbon, [x, 0.076, 0.196], [w, 0.152, 0.028]);
    b.block(brass, [x, 0.161, 0.196], [w, 0.013, 0.023]);
  }
  b.block(ink, [-0.433, 1.08, 0.118], [0.105, 0.368, 0.026], 0.0068);
  b.block(bronze, [-0.433, 1.002, 0.135], [0.091, 0.199, 0.011], 0.0028);
  for (const y of [0.923, 1.083]) {
    b.pin(ink, [-0.434, y, 0.139], [-0.434, y, 0.1409], 0.0046, 14);
    b.pin(bronze, [-0.434, y, 0.14], [-0.434, y, 0.1416], 0.0041, 14, 0.0036);
    b.block(ink, [-0.434, y, 0.1416], [0.0057, 0.00079, 0.00018]);
  }
  b.pin(ink, [-0.434, 1.015, 0.137], [-0.434, 1.015, 0.145], 0.034, 28);
  b.pin(steel, [-0.434, 1.015, 0.144], [-0.434, 1.015, 0.15], 0.032, 28, 0.029);
  b.pin(bronze, [-0.434, 1.015, 0.149], [-0.434, 1.015, 0.153], 0.027, 28);
  b.pin(steel, [-0.434, 1.015, 0.151], [-0.434, 1.015, 0.194], 0.014, 22);
  const grip = lathed(
    [
      [0, 0],
      [0.013, 0],
      [0.015, 0.002],
      [0.016, 0.009],
      [0.016, 0.032],
      [0.015, 0.036],
      [0.013, 0.039],
      [0.013, 0.159],
      [0.0136, 0.166],
      [0.0134, 0.17],
      [0.012, 0.172],
      [0, 0.172],
    ],
    22,
  );
  b.add(steel, grip.rotateZ(-Math.PI / 2).translate(-0.453, 1.015, 0.194));
  b.pin(bronze, [-0.416, 1.015, 0.194], [-0.411, 1.015, 0.194], 0.0147, 22);
  b.block(ready, [-0.433, 1.226, 0.133], [0.042, 0.006, 0.003]);
  b.pin(brass, [0, 1.573, 0.106], [0, 1.573, 0.117], 0.021, 12);
  b.pin(ink, [0, 1.573, 0.116], [0, 1.573, 0.12], 0.011, 10);
  b.block(brass, [-0.89, 1.59, 0.202], [0.344, 0.19, 0.036], 0.008);
  b.block(carbon, [-0.89, 1.265, 0.201], [0.154, 0.218, 0.035], 0.014);
  b.pin(brass, [-0.89, 1.265, 0.213], [-0.89, 1.265, 0.226], 0.039, 36, 0.036);
  b.pin(ink, [-0.89, 1.265, 0.224], [-0.89, 1.265, 0.23], 0.033, 36, 0.031);
  b.block(ready, [-0.89, 1.339, 0.22], [0.036, 0.006, 0.004]);
}

export function landing(b: Kit) {
  b.block(ink, [0, 1.746, 0.033], [5.96, 3.492, 0.106]);
  b.block(walnut, [0, 2.967, 0.139], [5.856, 0.966, 0.112]);
  for (const s of [-1, 1]) {
    const x = s * liftBank.doorOffset;
    for (const half of [-1, 1]) {
      const leaf = x + (half * liftBank.doorWidth) / 4;
      b.block(bronze, [leaf, 1.225, 0.11], [0.774, 2.405, 0.051]);
      b.block(steel, [leaf, 1.227, 0.136], [0.716, 2.31, 0.012]);
      b.block(ink, [leaf, 1.091, 0.145], [0.718, 0.032, 0.008]);
      b.block(brass, [leaf, 1.091, 0.15], [0.712, 0.015, 0.005]);
      b.block(carbon, [leaf, 0.139, 0.15], [0.758, 0.223, 0.018]);
      b.block(oak, [x + 0.863 * half, 1.29, 0.175], [0.154, 2.58, 0.204]);
      b.block(brass, [x + 0.794 * half, 1.22, 0.269], [0.024, 2.44, 0.034]);
    }
    b.block(ink, [x, 0.013, 0.217], [1.6, 0.026, 0.235]);
    for (const z of [0.179, 0.202, 0.225]) b.block(steel, [x, 0.026, z], [1.58, 0.004, 0.012]);
    b.block(brass, [x, 2.47, 0.178], [1.62, 0.067, 0.218]);
    b.block(carbon, [x, 2.512, 0.167], [1.69, 0.052, 0.154]);
    b.block(light, [x, 2.461, 0.284], [1.434, 0.018, 0.012]);
    b.block(shell, [s * 2.59, 1.687, 0.19], [0.65, 3.374, 0.314], 0.057);
    b.block(carbon, [s * 2.59, 0.085, 0.349], [0.59, 0.17, 0.016]);
    b.block(brass, [s * 2.59, 1.67, 0.355], [0.134, 1.855, 0.026], 0.012);
    b.block(light, [s * 2.59, 1.67, 0.374], [0.058, 1.77, 0.022], 0.009);
  }
  b.block(shell, [0, 1.28, 0.166], [0.702, 2.56, 0.201]);
  b.block(carbon, [0, 0.082, 0.272], [0.711, 0.164, 0.023]);
  const h = liftBank.callHeight;
  b.block(ink, [0, 1.406, 0.274], [0.317, 0.604, 0.034], 0.012);
  b.block(brass, [0, 1.406, 0.292], [0.304, 0.594, 0.024], 0.011);
  b.block(carbon, [0, 1.406, 0.305], [0.286, 0.575, 0.019], 0.009);
  b.block(ink, [0, 1.563, 0.315], [0.248, 0.135, 0.009], 0.004);
  b.pin(ink, [0, h, 0.311], [0, h, 0.329], 0.078, 40);
  b.pin(brass, [0, h, 0.328], [0, h, 0.337], 0.073, 40, 0.068);
  b.pin(light, [0, h, 0.336], [0, h, 0.339], 0.062, 40);
  const call = lathed(
    [
      [0.056, 0.338],
      [0.056, 0.343],
      [0.055, 0.345],
      [0.053, 0.3465],
      [0.05, 0.347],
      [0.04, 0.3467],
      [0.024, 0.3458],
      [0, 0.345],
    ],
    44,
  );
  b.add(carbon, call.rotateX(Math.PI / 2).translate(0, h, 0));
  const arrow = new Shape();
  arrow.moveTo(-0.024, 0.007);
  arrow.lineTo(0, -0.016);
  arrow.lineTo(0.024, 0.007);
  arrow.lineTo(0.02, 0.011);
  arrow.lineTo(0, -0.008);
  arrow.lineTo(-0.02, 0.011);
  arrow.closePath();
  b.add(
    ready,
    new ExtrudeGeometry(arrow, {
      depth: 0.0016,
      bevelThickness: 0.00035,
      bevelSize: 0.00049,
      bevelSegments: 1,
    }).translate(0, h, 0.3446),
  );
  b.block(carbon, [0, 2.938, 0.23], [2.928, 0.61, 0.09], 0.035);
  b.block(brass, [0, 3.37, 0.281], [5.951, 0.029, 0.433]);
  b.block(shell, [0, 3.454, 0.275], [6.042, 0.164, 0.478], 0.031);
  b.block(light, [0, 3.351, 0.439], [5.51, 0.013, 0.063]);
}

export function plaques(art: Kit, shade: Kit, cabinAngle: number, liftAngle: number) {
  art.angle = shade.angle = cabinAngle;
  art.plate([-0.89, 1.59, 0.221], 0.302, 0.151, numberTile, false, [0xffffff, 0.5, 0.02, 0, 0.31]);
  shade.wallShadow(-0.14, 2.72, 3.27, 0.6);
  shade.shadow(-0.14, 0.209, 2.538, 0.374, 0.6);
  art.angle = shade.angle = liftAngle;
  art.plate([0, 2.938, 0.277], 2.826, 0.53, directionTile, false, [0xffffff, 0.5, 0.02, 0, 0.32]);
  art.plate([0, 1.563, 0.321], 0.231, 0.108, callTile, false, [0xffffff, 0.33, 0.042, 0, 0.725]);
  shade.wallShadow(0, 7.53, 4.16, 0.6);
  shade.shadow(0, 0.338, 7.363, 0.628, 0.57);
}
