import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import {
  Parts,
  type V,
  type Paint,
  aqua,
  gun,
  zinc,
  rubber,
  warm,
  dark,
  orange,
} from './room-parts';
import {
  railX,
  railZ,
  ceramic,
  cast,
  carbon,
  anodized,
  hardChrome,
  skirtRadius,
  skirtSegments,
  bufferStroke,
  mount,
  piston,
  tau,
} from './elevator-model-yard';
import { fixture } from './capsule-model-skin';
import { guideFrame } from './elevator-suspension';
import { guideAnchors } from './elevator-model-guide';

function gallery(p: Parts) {
  const section = (paint: Paint, from: [number, number], to: [number, number]) => {
    p.add(paint, new T.LatheGeometry([new T.Vector2(...from), new T.Vector2(...to)], 80));
  };
  section(carbon, [2.32, -2.06], [2.32, -4.14]);
  section(gun, [2.32, -4.14], [4.71, -4.14]);
  section(cast, [4.71, -4.14], [5.06, -3.75]);
  section(carbon, [5.06, -3.75], [5.06, -2.33]);
  section(ceramic, [5.06, -2.33], [4.94, -2.06]);
  section(cast, [4.94, -2.06], [2.32, -2.06]);
  section(anodized, [2.41, -2.046], [2.32, -2.046]);
  section(carbon, [2.32, -2.046], [2.32, -2.06]);
  section(zinc, [2.32, -2.235], [2.295, -2.274]);
  section(cast, [2.295, -2.274], [2.295, -2.613]);
  section(carbon, [2.295, -2.613], [2.32, -2.639]);
  section(gun, [10.21, -2.53], [10.21, -4.17]);
  section(carbon, [10.21, -4.17], [11.44, -4.17]);
  section(cast, [11.44, -4.17], [11.87, -3.82]);
  section(ceramic, [11.87, -3.82], [11.87, -2.74]);
  section(gun, [11.87, -2.74], [11.57, -2.53]);
  section(zinc, [11.57, -2.53], [10.21, -2.53]);
  section(carbon, [10.21, -2.681], [10.158, -2.649]);
  section(anodized, [10.158, -2.649], [10.158, -2.552]);
  section(gun, [10.158, -2.552], [10.21, -2.53]);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const radial = (r: number, y: number, u = 0): V => [
      Math.sin(a) * r + Math.cos(a) * u,
      y,
      Math.cos(a) * r - Math.sin(a) * u,
    ];
    for (const s of [-1, 1]) {
      p.rod(gun, radial(9.976, -2.72, s * 0.751), radial(10.36, -2.736, s * 0.774), 0.231, 16);
      p.rod(zinc, radial(9.916, -2.72, s * 0.749), radial(10.003, -2.726, s * 0.754), 0.208, 16);
      p.rod(cast, radial(4.81, -2.56, s * 0.411), radial(10.46, -2.734, s * 0.78), 0.164);
      p.rod(gun, radial(4.81, -3.751, s * 0.411), radial(10.58, -3.97, s * 0.78), 0.108);
      p.rod(zinc, radial(4.86, -3.753, s * 0.42), radial(7.56, -2.641, s * 0.587), 0.093);
      p.rod(cast, radial(7.56, -2.641, s * 0.587), radial(10.52, -3.95, s * 0.78), 0.11);
    }
    p.rod(cast, radial(7.56, -2.641, -0.587), radial(7.56, -2.641, 0.587), 0.113);
    p.box(carbon, radial(10.862, -2.485), [1.85, 0.235, 0.539], 0.052, [0, a, 0]);
    p.box(i % 3 ? warm : aqua, radial(10.862, -2.357), [1.661, 0.03, 0.139], 0, [0, a, 0]);
  }
  for (const s of [-1, 1]) {
    const x = s * 1.312;
    p.rod(cast, [x, -0.269, 3.77], [x, -0.56, 14.096], 0.163);
    p.rod(gun, [x, -2.94, 10.748], [x, -0.566, 14.666], 0.201);
    p.rod(gun, [x, -2.826, 10.975], [x, -0.087, 9.001], 0.169);
    p.rod(cast, [x, -2.598, 10.746], [x, -2.37, 10.746], 0.329, 16);
    p.rod(anodized, [x, -2.416, 10.746], [x, -2.39, 10.746], 0.339, 16);
    p.rod(cast, [x, -2.374, 3.867], [x, -0.019, 5.63], 0.163);
    p.rod(zinc, [x, -0.014, 5.66], [x, -0.369, 5.66], 0.246);
    p.rod(cast, [s * 4.845, -3, 3.53], [s * 3.825, -2.444, 2.821], 0.207);
    p.rod(gun, [s * 5.905, -3, 5.543], [s * 7.598, -3.548, 7.286], 0.216);
  }
  guideFrame(p, false);
}

const captureAngles = [-35, 0, 35].map((i) => (i * Math.PI) / skirtSegments);
const snubberRadius = 0.083;

function centringRoller(ctx: VehicleContext, parent: T.Group, finish: T.Material) {
  const p = new Parts();
  p.rod(cast, [-0.327, 0, 0], [0.327, 0, 0], 0.038, 16);
  p.rod(rubber, [-0.204, 0, 0], [0.204, 0, 0], snubberRadius, 32);
  for (const side of [-1, 1]) {
    const at = (x: number, z = 0): V => [side * x, 0, z];
    p.rod(zinc, at(0.204), at(0.22), 0.073, 20);
    p.rod(carbon, at(0.22), at(0.24), 0.055, 16);
    p.rod(cast, at(0.239), at(0.322), 0.068, 16);
    p.rod(anodized, at(0.322), at(0.333), 0.044, 12);
    p.rod(gun, at(0.332), at(0.336), 0.023, 6);
    p.rod(hardChrome, at(0.28, -0.025), at(0.28, -0.369), 0.043, 16);
  }
  const [roller] = p.meshes(ctx);
  const bank = ctx.bag.track(new T.InstancedMesh(roller!.geometry, finish, captureAngles.length));
  bank.name = 'Selene · centring rollers';
  bank.castShadow = bank.receiveShadow = true;
  const pose = new T.Matrix4();
  parent.add(bank);
  let previous = -1;
  return (settle: number) => {
    if (settle === previous) return;
    previous = settle;
    const r = skirtRadius + snubberRadius + bufferStroke * (1 - settle);
    for (const [i, a] of captureAngles.entries()) {
      pose.makeRotationY(-a).setPosition(r * Math.sin(a), -0.064, -r * Math.cos(a));
      bank.setMatrixAt(i, pose);
    }
    bank.instanceMatrix.needsUpdate = true;
  };
}

function collector(p: Parts, a: number) {
  const radial = (r: number, y: number, u = 0): V => [
    Math.sin(a) * r + Math.cos(a) * u,
    y,
    -Math.cos(a) * r + Math.sin(a) * u,
  ];
  p.box(gun, radial(2.84, -1.836), [1.038, 0.494, 0.716], 0.058, [0, -a, 0]);
  p.box(ceramic, radial(2.747, -0.924), [0.932, 1.477, 0.249], 0.097, [0, -a, 0]);
  p.box(carbon, radial(2.596, -0.617), [0.799, 0.766, 0.098], 0.034, [0, -a, 0]);
  const head = fixture(p, radial(2.871, -0.048), -0.46, -a);
  head.box(cast, [0, 0, 0], [0.908, 0.574, 0.23], 0.056);
  head.box(orange, [0, 0.232, 0], [0.924, 0.062, 0.244], 0.019);
  head.box(carbon, [0, 0.128, 0.118], [0.684, 0.12, 0.049], 0.017);
  head.box(zinc, [0, 0.128, 0.141], [0.49, 0.078, 0.01], 0.005);
  head.box(warm, [0, 0.128, 0.148], [0.436, 0.045, 0.007], 0.002);
  p.rod(gun, radial(2.877, -0.678, -0.534), radial(2.877, -0.678, 0.534), 0.146, 16);
  for (const d of [-1, 1]) {
    head.rod(hardChrome, [d * 0.291, 0.128, 0.14], [d * 0.291, 0.128, 0.152], 0.016, 6);
    p.rod(gun, radial(2.91, -0.064, d * 0.28), radial(2.693, -0.064, d * 0.28), 0.079, 16);
    p.rod(anodized, radial(2.714, -0.064, d * 0.28), radial(2.688, -0.064, d * 0.28), 0.082, 16);
    p.rod(carbon, radial(2.69, -0.064, d * 0.28), radial(2.681, -0.064, d * 0.28), 0.063, 16);
    p.rod(anodized, radial(2.877, -0.678, d * 0.531), radial(2.877, -0.678, d * 0.559), 0.093, 12);
    p.rod(rubber, radial(3.95, -2.121, d * 0.291), radial(3.95, -1.84, d * 0.291), 0.224, 12);
    piston(p, radial(3.95, -1.896, d * 0.291), radial(2.881, -0.68, d * 0.291), 0.12);
  }
}

function cradle(p: Parts, pads: Parts) {
  for (const a of captureAngles) collector(p, a);
  for (const side of [-1, 1]) {
    const x = side * railX;
    p.box(carbon, [x, -1.666, railZ], [1.045, 0.899, 1.335], 0.134);
    p.box(cast, [x, -1.275, railZ], [0.946, 0.31, 1.248], 0.045);
    p.box(gun, [x, -1.015, railZ], [0.893, 0.317, 0.34], 0.057);
    p.box(anodized, [x, -0.895, railZ], [0.905, 0.049, 0.349], 0.013);
    for (const d of [-1, 1]) {
      const z = railZ + d * 0.342;
      p.rod(gun, [x, -1.281, z], [x, -0.953, z], 0.209, 18);
      p.rod(anodized, [x, -0.996, z], [x, -0.929, z], 0.219, 18);
      p.rod(carbon, [x, -0.938, z], [x, -0.912, z], 0.169, 20);
      p.rod(zinc, [x, -0.918, z], [x, -0.907, z], 0.146, 20);
      for (let i = 0; i < 6; i++) {
        const dx = 0.191 * Math.cos((tau * i) / 6),
          dz = 0.191 * Math.sin((tau * i) / 6);
        p.rod(gun, [x + dx, -0.934, z + dz], [x + dx, -0.918, z + dz], 0.016, 6);
      }
      pads.rod(hardChrome, [x, -1.131, z], [x, -0.714, z], 0.127, 18);
      pads.rod(gun, [x, -0.812, z], [x, -0.745, z], 0.156, 20);
      pads.rod(zinc, [x, -0.798, z], [x, -0.773, z], 0.163, 20);
      pads.rod(dark, [x, -0.765, z], [x, -0.645, z], 0.194, 20);
      pads.rod(zinc, [x, -0.681, z], [x, -0.63, z], 0.176, 20);
      pads.rod(aqua, [x, -0.718, z], [x, -0.7, z], 0.197, 20);
    }
  }
}

export function landing(ctx: VehicleContext, parent: T.Group, finish: T.Material) {
  const fixed = new Parts(),
    pads = new Parts();
  gallery(fixed);
  guideAnchors(fixed, false);
  cradle(fixed, pads);
  const engage = centringRoller(ctx, parent, finish);
  const cushion = new T.Group();
  cushion.name = 'Selene · receiver stroke';
  parent.add(cushion);
  mount(ctx, parent, 'transfer gallery', fixed, finish);
  mount(ctx, cushion, 'capture seats', pads, finish);
  const lamps = ctx.bag.track(new T.MeshBasicMaterial());
  const trim = ctx.bag.track(new T.RingGeometry(2.46, 2.518, 80).rotateX(-Math.PI / 2));
  const signal = new T.Mesh(trim, lamps);
  signal.position.y = -2.052;
  parent.add(signal);
  const colors = [0x5adce4, 0xffba53, 0x91aaff];
  return (destination: number, settle: number) => {
    cushion.position.y = bufferStroke * (1 - settle);
    engage(settle);
    lamps.color.setHex(colors[destination]!).multiplyScalar(1.35 + settle * 0.85);
  };
}
