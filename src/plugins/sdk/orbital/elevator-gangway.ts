import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import {
  Parts,
  type Paint,
  type V,
  warm,
  aqua,
  orange,
  gun,
  rubber,
  pearl,
  zinc,
  shadow,
} from './room-parts';
import {
  anodized,
  ceramic,
  carbon,
  hardChrome,
  cast,
  mount,
  piston,
  tau,
} from './elevator-model-yard';

const axis = 1.31;
const radius = 1.748;
const collar = (z: number, r: number, width: number, steps = 40) =>
  new T.TorusGeometry(r, width, 7, steps).translate(0, axis, z);

function seal(p: Parts) {
  p.box(cast, [0, -0.099, 2.592], [2.41, 0.197, 1], 0.033);
  p.box(hardChrome, [0, -0.015, 2.179], [1.76, 0.035, 0.178], 0.005);
  for (const s of [-1, 1]) {
    p.box(gun, [s * 0.943, 1.172, 2.519], [0.272, 2.52, 0.821], 0.051);
    p.box(rubber, [s * 0.832, 1.187, 2.1255], [0.074, 2.368, 0.091], 0.022);
    p.box(hardChrome, [s * 0.867, 1.194, 2.17], [0.04, 2.381, 0.084], 0.007);
    p.box(anodized, [s * 0.953, 1.165, 2.11], [0.089, 1.72, 0.032], 0.012);
    for (const y of [0.26, 2.056]) {
      p.rod(hardChrome, [s * 1.086, y, 2.242], [s * 1.086, y, 2.914], 0.064, 12);
      p.rod(cast, [s * 0.942, y, 2.238], [s * 1.133, y, 2.238], 0.11, 12);
      p.rod(anodized, [s * 1.131, y, 2.238], [s * 1.148, y, 2.238], 0.073, 12);
    }
  }
  p.box(gun, [0, 2.46, 2.526], [2.115, 0.226, 0.826], 0.042);
  p.box(rubber, [0, 2.394, 2.134], [1.68, 0.074, 0.094], 0.016);
  p.box(aqua, [0, 2.407, 2.158], [1.316, 0.025, 0.05]);
}

function vestibule(p: Parts) {
  const sealHeight = 2.57;
  for (const s of [-1, 1]) {
    for (const y of [0.26, 2.056]) {
      p.rod(gun, [s * 1.086, y, 2.786], [s * 1.086, y, 3.489], 0.118, 14);
      p.rod(anodized, [s * 1.086, y, 2.756], [s * 1.086, y, 2.829], 0.128, 14);
    }
    p.box(ceramic, [s * 1.325, 1.272, 3.474], [0.223, 2.15, 1.068], 0.066);
    p.box(cast, [s * 1.17, 1.267, 3.439], [0.197, sealHeight, 0.892], 0.028);
    p.box(warm, [s * 0.994, 1.275, 3.022], [0.042, 2.212, 0.067]);
    p.box(gun, [s * 1.321, 1.13, 3.031], [0.131, 0.35, 0.299], 0.041);
    p.box(rubber, [s * 1.337, 1.13, 2.858], [0.105, 0.275, 0.076], 0.019);
    p.box(aqua, [s * 1.337, 1.13, 2.8], [0.023, 0.132, 0.044]);
    p.box(orange, [s * 0.88, 0.007, 3.24], [0.044, 0.01, 1.04]);
  }
  p.box(ceramic, [0, 2.664, 3.478], [2.436, 0.24, 1.04], 0.065);
  p.box(carbon, [0, -0.186, 3.476], [2.462, 0.309, 1.058], 0.039);
  p.box(warm, [0, 2.531, 3.786], [1.24, 0.033, 0.109]);
  p.add(cast, collar(3.927, 1.74, 0.104));
}

function barrel(p: Parts) {
  const roof = (paint: Paint, r: number, a: number, width: number) => {
    const g = new T.CylinderGeometry(r, r, 8.72, 20, 1, true, a - width / 2, width);
    p.add(paint, g.rotateX(-Math.PI / 2).translate(0, axis, 8.21));
  };
  roof(ceramic, 1.774, 0, 1.393);
  roof(carbon, 1.771, Math.PI, 1.571);
  p.box(gun, [0, -0.089, 7.753], [2.41, 0.166, 9.497], 0.012);
  p.box(rubber, [0, -0.014, 7.753], [1.65, 0.026, 9.491]);
  for (let i = 0; i < 11; i++) {
    const z = 3.442 + 0.826 * i;
    p.box([0x475157, 0.67, 0.13], [0, -0.002, z], [1.604, 0.008, 0.811]);
    for (const s of [-1, 1]) p.box(anodized, [s * 0.694, 0.004, z - 0.383], [0.168, 0.004, 0.026]);
  }
  for (const s of [-1, 1]) {
    p.rod(gun, [s * 1.28, 2.617, 3.86], [s * 1.28, 2.617, 12.55], 0.102);
    p.rod(zinc, [s * 1.36, 0.023, 3.86], [s * 1.36, 0.023, 12.55], 0.131);
    p.rod(anodized, [s * 1.16, 0.066, 3.81], [s * 1.16, 0.066, 12.55], 0.034);
    p.rod(zinc, [s * 1.497, 1.038, 3.88], [s * 1.497, 1.038, 12.4], 0.033);
    p.box(hardChrome, [s * 0.881, -0.004, 7.811], [0.048, 0.011, 9.353]);
  }
  for (let i = 0; i <= 5; i++) {
    const z = 3.932 + 1.69 * i;
    p.add(i % 5 === 0 ? ceramic : cast, collar(z, radius, 0.09));
    p.add(zinc, collar(z + 0.095, radius + 0.027, 0.029));
    for (const s of [-1, 1]) {
      p.rod(cast, [s * 1.497, 1.038, z], [s * 1.727, 1.038, z], 0.042);
      p.rod(gun, [s * 1.348, 2.689, z], [s * 1.34, 0.013, z + 1.69 * (i === 5 ? 0 : 1)], 0.059);
      if (i === 5) continue;
      p.box(pearl, [s * 0.641, 2.867, z + 0.829], [0.061, 0.04, 1.148]);
      p.box(aqua, [s * 1.079, 0.012, z + 0.821], [0.022, 0.025, 0.93]);
    }
  }
  p.box(gun, [0, 2.479, 12.176], [2.124, 0.249, 0.262], 0.045);
  p.box(warm, [0, 2.415, 12.032], [1.477, 0.038, 0.047], 0.007);
  p.box(rubber, [0, 1.221, 12.159], [0.081, 2.439, 0.069]);
  for (const s of [-1, 1]) {
    const x = s * 0.437;
    p.box(cast, [s * 0.984, 1.156, 12.187], [0.211, 2.381, 0.271], 0.058);
    p.box(aqua, [s * 0.937, 1.276, 12.047], [0.025, 1.782, 0.022]);
    p.box(ceramic, [s * 0.457, 1.196, 12.164], [0.882, 2.392, 0.103], 0.036);
    p.box(gun, [s * 0.429, 0.292, 12.084], [0.719, 0.376, 0.074], 0.021);
    p.rod(gun, [x, 1.53, 12.123], [x, 1.53, 12.045], 0.303, 24);
    p.rod(anodized, [x, 1.53, 12.047], [x, 1.53, 12.023], 0.263, 24);
    p.rod(shadow, [x, 1.53, 12.032], [x, 1.53, 12.013], 0.225, 24);
    p.rod([0x355974, 0.27, 0.33], [x, 1.53, 12.017], [x, 1.53, 12.009], 0.194, 24);
    p.box(carbon, [s * 0.134, 0.936, 12.08], [0.106, 0.393, 0.071], 0.025);
    p.rod(zinc, [s * 0.134, 0.812, 12.034], [s * 0.134, 1.061, 12.034], 0.022, 12);
  }
}

function pressureHousing(p: Parts) {
  p.rod(carbon, [0, axis, 12.312], [0, axis, 17.06], 2.222, 36);
  p.rod(ceramic, [0, axis, 13.03], [0, axis, 16.23], 2.296, 36);
  p.add(cast, collar(12.521, 2.184, 0.218));
  p.add(anodized, collar(12.689, 2.303, 0.056));
  p.add(cast, collar(16.462, 2.179, 0.21));
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    const point = (r: number, z: number): V => [Math.cos(a) * r, axis + Math.sin(a) * r, z];
    p.rod(gun, point(2.17, 12.33), point(2.43, 12.33), 0.128, 10);
    piston(p, point(2.397, 12.349), point(2.391, 13.502), 0.09);
    p.rod(zinc, point(2.32, 13.53), point(2.18, 13.53), 0.114, 10);
    p.rod(gun, point(2.333, 13.491), point(2.333, 16.462), 0.072, 10);
  }
}

export function gangway(ctx: VehicleContext, parent: T.Group, finish: T.Material) {
  const lip = new Parts(),
    collars = new Parts();
  seal(lip);
  vestibule(collars);
  barrel(collars);
  pressureHousing(collars);
  const telescope = new T.Group();
  telescope.name = 'Selene · retracting pressure collar';
  parent.add(telescope);
  mount(ctx, parent, 'pressure gangway', collars, finish);
  mount(ctx, telescope, 'boarding seal', lip, finish);
  const glass = ctx.bag.track(
    new T.MeshStandardMaterial({
      name: 'Selene · service passage windows',
      color: 0x365361,
      metalness: 0.19,
      roughness: 0.24,
      transparent: true,
      depthWrite: false,
      opacity: 0.51,
      side: T.DoubleSide,
    }),
  );
  const sleeve = ctx.bag.track(new T.CylinderGeometry(radius, radius, 8.503, 40, 1, true));
  const windows = new T.Mesh(sleeve, glass);
  windows.position.set(0, axis, 8.126);
  windows.rotation.x = Math.PI / 2;
  parent.add(windows);
  return telescope;
}
