import {
  CanvasTexture,
  ExtrudeGeometry,
  Shape,
  TorusGeometry,
  type Group,
  type Node,
} from 'three/webgpu';
import { positionLocal, texture, vec2, vec3 } from 'three/tsl';
import { shipNames } from '@/plugins/sdk/orbital-names';
import type { VehicleContext } from '@/plugins/sdk';
import {
  Parts,
  gun,
  dark,
  shadow,
  zinc,
  rubber,
  orange,
  warm,
  pearl,
  type Paint,
} from './room-parts';
import {
  anodized,
  ceramic,
  cast,
  carbon,
  guidePort,
  hardChrome,
  railZ,
  mount,
  structure,
  tau,
} from './elevator-model-yard';
import { disk, fixture, rounded, turn, web } from './capsule-model-skin';
import { frameOcclusion, underbody } from './elevator-underbody';
import { roof, roofContact } from './elevator-coachroof';
import { observationPort } from './elevator-model-trim';

const enamel: Paint = [0xb3b9b8, 0.44, 0.18];
const dusk: Paint = [0x253646, 0.42, 0.47];
const stripe: Paint = [0xbc4b27, 0.42, 0.21];

function surround(p: Parts) {
  const { halfWidth, halfHeight, radius } = observationPort;
  const arc = (lip: number, d: number) =>
    rounded(halfWidth + lip, halfHeight + lip, radius + lip, (u, v) => [u, v, d], 5);
  let last = arc(0.115, 0.018);
  const step = (paint: Paint, lip: number, d: number) => {
    const next = arc(lip, d);
    p.add(paint, web(last, next));
    last = next;
  };
  step(dusk, 0.115, 0.116);
  step(cast, 0.109, 0.133);
  step(hardChrome, 0.099, 0.139);
  step(gun, 0.094, 0.139);
  step(dark, 0.091, 0.136);
  step(gun, 0.038, 0.136);
  step(zinc, 0.031, 0.131);
  step(dark, 0.018, 0.097);
  step(rubber, 0.012, 0.087);
  step(anodized, 0.01, 0.078);
  step(carbon, 0.004, 0.065);
  step(rubber, 0, 0.001);
  for (const s of [-1, 1]) {
    const fastener = (x: number, y: number) => {
      disk(p, shadow, 0.135, 0.016, 0.002, 12, x, y);
      disk(p, zinc, 0.137, 0.011, 0.004, 6, x, y);
    };
    for (const x of [-1.112, -0.56, 0, 0.56, 1.112]) fastener(x, s * (halfHeight + 0.066));
    for (const y of [-0.845, -0.282, 0.282, 0.845]) fastener(s * (halfWidth + 0.066), y);
  }
}

function flank(p: Parts, s: number) {
  const { z, y, pane } = observationPort;
  const wall = fixture(p, [s * pane, y, z], 0, (s * Math.PI) / 2);
  surround(wall);
  const base = (depth: number) => s * (pane + depth);
  p.box(cast, [s * 2.292, 1.425, railZ], [0.246, 3.069, 1.05], 0.042);
  p.box(dusk, [base(0.077), 1.424, 1.236], [0.169, 2.992, 0.321], 0.036);
  p.box(ceramic, [base(0.078), 1.426, -1.934], [0.146, 2.985, 0.753], 0.062);
  p.box(gun, [base(0.149), 1.282, -1.949], [0.049, 1.691, 0.166], 0.023);
  p.box(shadow, [base(0.174), 1.282, -1.949], [0.014, 1.593, 0.114], 0.006);
  p.box(warm, [base(0.182), 1.282, -1.949], [0.007, 1.504, 0.036], 0.003);
  for (const h of [0.287, 2.27]) {
    p.box(cast, [base(0.152), h, -1.95], [0.027, 0.11, 0.144], 0.012);
    p.rod(zinc, [base(0.165), h, -1.95], [base(0.174), h, -1.95], 0.033, 6);
  }
  p.box(dusk, [base(0.047), 2.606, z], [0.097, 0.674, 2.616], 0.021);
  for (const end of [-1, 1]) {
    const mid = z + end * 0.654;
    p.box(ceramic, [base(0.099), 2.611, mid], [0.107, 0.634, 1.294], 0.029);
    for (const dz of [-0.541, 0.541]) {
      const a = mid + dz;
      p.rod(cast, [base(0.151), 2.753, a], [base(0.154), 2.753, a], 0.021, 12);
      p.rod(hardChrome, [base(0.154), 2.753, a], [base(0.156), 2.753, a], 0.012, 6);
    }
  }
  for (const [a, w] of [
    [-1.937, 0.628],
    [z - 0.654, 1.235],
    [z + 0.654, 1.235],
  ] as const) {
    p.box(stripe, [base(0.155), 2.508, a], [0.007, 0.067, w]);
    p.box(anodized, [base(0.155), 2.446, a], [0.007, 0.009, w]);
  }
  for (const h of [0.676, 2.142]) {
    p.box(cast, [base(0.159), h, 1.24], [0.024, 0.609, 0.213], 0.012);
    p.box(dark, [base(0.17), h, 1.24], [0.024, 0.555, 0.177], 0.01);
    for (let i = -3; i <= 3; i++)
      p.box(gun, [base(0.182), h + i * 0.067, 1.24], [0.012, 0.033, 0.143], 0.003);
  }
}

function service(p: Parts, face: number) {
  const forward = face < 0;
  const plane = forward ? -2.32 : 2.47;
  const shell = fixture(p, [0, 0, plane], 0, forward ? Math.PI : 0);
  shell.box(dusk, [0, 1.42, 0], [4.63, 3.08, 0.13], 0.06);
  for (const s of [-1, 1]) {
    const x = -s * guidePort.x;
    const port = fixture(shell, [x, 0, 0]);
    port.box(enamel, [0, 1.428, 0.075], [1.1, 2.935, 0.12], 0.054);
    port.box(gun, [0, 1.408, 0.134], [0.806, 0.819, 0.062], 0.019);
    port.box(rubber, [0, 1.408, 0.163], [0.76, 0.77, 0.033], 0.014);
    for (let j = 0; j < 9; j++) {
      port.box(cast, [0, 1.087 + j * 0.08, 0.192], [0.698, 0.041, 0.082], 0.009, [-0.349, 0, 0]);
    }
    port.box(dark, [0, 2.734, 0.134], [0.532, 0.136, 0.051], 0.022);
    port.box(pearl, [0, 2.734, 0.167], [0.41, 0.041, 0.021], 0.008);
    if (forward && s === 1) {
      for (const h of [guidePort.lower, guidePort.upper]) {
        const pin = fixture(shell, [-guidePort.x, h, 0]);
        pin.box(dusk, [0, 0, 0.14], [0.522, 0.44, 0.053], 0.025);
        disk(pin, anodized, 0.161, 0.182, 0.031, 56);
        disk(pin, carbon, 0.191, 0.158, 0.032, 56);
        disk(pin, hardChrome, 0.218, 0.134, plane - guidePort.z - 0.218, 56);
        for (const dx of [-0.204, 0.204])
          for (const dy of [-0.15, 0.15]) disk(pin, zinc, 0.166, 0.019, 0.011, 6, dx, dy);
      }
    } else {
      port.box(stripe, [0, 2.508, 0.137], [0.997, 0.067, 0.006]);
      port.box(anodized, [0, 2.446, 0.137], [0.997, 0.009, 0.006]);
      port.box(gun, [0, 0.444, 0.133], [0.618, 0.416, 0.035], 0.017);
      port.box(ceramic, [0, 0.444, 0.148], [0.589, 0.388, 0.026], 0.012);
      port.box(dark, [0, 0.444, 0.162], [0.153, 0.056, 0.02], 0.01);
      port.box(zinc, [0, 0.441, 0.171], [0.081, 0.027, 0.017], 0.005);
    }
    for (const h of [0.134, 0.93, 1.892, 2.768]) {
      for (const dx of [-0.437, 0.437]) {
        disk(port, gun, 0.134, 0.021, 0.003, 12, dx, h);
        disk(port, zinc, 0.137, 0.013, 0.006, 6, dx, h);
      }
    }
    shell.box(zinc, [s * 1.062, 1.42, 0.08], [0.04, 2.89, 0.066], 0.016);
  }
  if (forward) radiator(shell);
  else hatch(shell);
}

function radiator(p: Parts) {
  p.box(cast, [0, 1.424, 0.092], [1.969, 2.718, 0.083], 0.04);
  p.box(dark, [0, 1.424, 0.132], [1.904, 2.652, 0.066], 0.027);
  for (const s of [-1, 1]) {
    const panel = fixture(p, [s * 0.457, 1.428, 0.166]);
    panel.box(ceramic, [0, 0, 0], [0.896, 2.583, 0.062], 0.029);
    for (const h of [-0.565, 0.565]) {
      panel.box(gun, [0, h, 0.026], [0.794, 1.078, 0.046], 0.02);
      panel.box(shadow, [0, h, 0.044], [0.75, 1.04, 0.032], 0.013);
      for (let i = -6; i <= 6; i++) {
        panel.box(dusk, [i * 0.055, h, 0.061], [0.034, 0.976, 0.023], 0.005);
      }
    }
    for (const h of [-1.196, 1.196])
      panel.box(anodized, [0, h, 0.03], [0.531, 0.053, 0.012], 0.005);
  }
}

function hatchBadge(p: Parts, s: number) {
  const bearing = s < 0 ? Math.PI : 0;
  const diskHalf = (paint: Paint, r: number, z: number, thickness: number, cx = 0, cy = 0) => {
    const arc = Math.acos((0.021 - s * cx) / r);
    const shape = new Shape();
    shape.absarc(cx, cy, r, bearing - arc, bearing + arc, false);
    shape.closePath();
    const shape3D = new ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 16,
    });
    p.add(paint, shape3D.translate(0, 1.759, z));
  };
  diskHalf(gun, 0.348, 0.184, 0.018);
  diskHalf(zinc, 0.332, 0.201, 0.011);
  diskHalf(carbon, 0.309, 0.211, 0.012);
  const a = Math.acos(0.027 / 0.261);
  p.add(
    anodized,
    new TorusGeometry(0.261, 0.006, 8, 36, 2 * a).rotateZ(bearing - a).translate(0, 1.759, 0.223),
  );
  diskHalf(anodized, 0.164, 0.222, 0.005);
  diskHalf(carbon, 0.15, 0.226, 0.003, 0.049, 0.022);
}

function hatch(p: Parts) {
  p.box(gun, [0, 1.372, 0.087], [1.944, 2.639, 0.1], 0.036);
  p.box(carbon, [0, 1.372, 0.126], [1.82, 2.524, 0.06], 0.022);
  for (const s of [-1, 1]) {
    const leaf = fixture(p, [s * 0.42, 0, 0.157]);
    leaf.box(ceramic, [0, 1.368, 0], [0.814, 2.383, 0.063], 0.027);
    leaf.box(gun, [0, 0.439, 0.028], [0.72, 0.337, 0.041], 0.013);
    leaf.box(enamel, [0, 0.439, 0.047], [0.663, 0.298, 0.018], 0.008);
    leaf.box(dark, [-s * 0.226, 1.074, 0.03], [0.122, 0.325, 0.032], 0.012);
    const x = -s * 0.226;
    for (const y of [0.949, 1.199]) {
      disk(leaf, zinc, 0.045, 0.036, 0.011, 24, x, y);
      disk(leaf, cast, 0.055, 0.021, 0.059, 16, x, y);
    }
    leaf.rod(hardChrome, [x, 0.927, 0.108], [x, 1.221, 0.108], 0.019, 16);
    leaf.rod(carbon, [x, 0.978, 0.108], [x, 1.17, 0.108], 0.0215, 16);
    for (const h of [1.294, 2.199]) {
      leaf.box(cast, [s * 0.338, h, 0.033], [0.127, 0.17, 0.042], 0.011);
      leaf.rod(zinc, [s * 0.377, h - 0.085, 0.053], [s * 0.377, h + 0.085, 0.053], 0.029, 12);
    }
    leaf.box(stripe, [0, 2.376, 0.031], [0.738, 0.055, 0.006]);
    hatchBadge(p, s);
  }
}

function serviceLid(p: Parts) {
  turn(
    p,
    gun,
    [
      [3.132, 1.096],
      [3.177, 1.096],
      [3.2, 1.074],
      [3.2, 0.816],
      [3.178, 0.796],
    ],
    80,
  );
  turn(
    p,
    anodized,
    [
      [3.199, 1.036],
      [3.205, 1.032],
      [3.205, 1.018],
      [3.199, 1.016],
    ],
    80,
  );
  turn(
    p,
    hardChrome,
    [
      [3.161, 0.928],
      [3.219, 0.928],
      [3.227, 0.918],
      [3.227, 0.89],
      [3.2, 0.874],
    ],
    80,
  );
  p.rod(shadow, [0, 3.146, 0], [0, 3.201, 0], 0.846, 64);
  p.rod(enamel, [0, 3.192, 0], [0, 3.216, 0], 0.802, 64);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const lug = fixture(p, [Math.sin(a) * 0.969, 3.202, Math.cos(a) * 0.969], 0, a);
    const latch = i % 3 === 0;
    const top = latch ? 0.058 : -0.002;
    const z = latch ? -0.08 : 0;
    lug.rod(dark, [0, top - 0.002, z], [0, top + 0.008, z], 0.029, 12);
    lug.rod(zinc, [0, top + 0.007, z], [0, top + 0.021, z], 0.016, 6);
    if (latch) {
      lug.box(cast, [0, 0.027, -0.157], [0.164, 0.063, 0.269], 0.018);
      lug.box(orange, [0, 0.059, -0.161], [0.118, 0.005, 0.052], 0.002);
    }
  }
  for (const s of [-1, 1]) {
    p.box(cast, [0, 3.23, s * 0.45], [0.54, 0.048, 0.116], 0.02);
    p.box(dark, [0, 3.254, s * 0.45], [0.43, 0.01, 0.083], 0.004);
    p.rod(hardChrome, [-0.212, 3.272, s * 0.45], [0.212, 3.272, s * 0.45], 0.018, 32);
    for (const d of [-1, 1]) {
      p.box(gun, [0.213 * d, 3.264, 0.45 * s], [0.057, 0.068, 0.084], 0.017);
      p.rod(anodized, [0.238 * d, 3.268, 0.45 * s], [0.245 * d, 3.268, 0.45 * s], 0.021, 24);
    }
  }
}

function register(ctx: VehicleContext, coating: Node<'vec3'>) {
  const canvas = document.createElement('canvas');
  const density = 4;
  canvas.width = 512 * density;
  canvas.height = 64 * density;
  const c = canvas.getContext('2d');
  if (!c) return coating;
  c.scale(density, density);
  c.font = '700 30px "Avenir Next", "Helvetica Neue", Arial, sans-serif';
  c.textAlign = 'center';
  c.fillStyle = '#fff';
  c.letterSpacing = '2.2px';
  c.fillText(shipNames.selene.code, 128, 43, 172);
  c.fillText(shipNames.selene.name.en.toUpperCase(), 384, 43, 172);
  const stamp = ctx.bag.track(new CanvasTexture(canvas));
  stamp.anisotropy = 4;
  const p = positionLocal;
  const x = p.z.sub(observationPort.z).mul(p.x.sign()).negate();
  const y = p.y.sub(2.704);
  const face = p.x
    .abs()
    .sub(observationPort.pane + 0.1525)
    .abs()
    .smoothstep(0.001, 0.004)
    .oneMinus();
  const mark = texture(stamp, vec2(x.div(2.616), y.div(0.327)).add(0.5)).a.mul(face);
  const lip = p.y.sub(2.925).abs().smoothstep(0, 0.093).oneMinus().mul(face).mul(0.28);
  return coating.mul(vec3(-0.971, -0.936, -0.903).mul(mark).add(1)).mul(lip.oneMinus());
}

export function coachwork(ctx: VehicleContext, carrier: Group, limb: Node<'vec2'>) {
  const p = new Parts();
  for (const s of [-1, 1]) {
    service(p, s);
    flank(p, s);
    for (const h of [-0.19, 3.044]) {
      p.box(gun, [s * 2.13, h, 0.07], [0.493, 0.224, 4.886], 0.062);
      p.box(zinc, [s * 2.373, h, 0.044], [0.032, 0.087, 4.703], 0.011);
    }
  }
  roof(p, enamel);
  serviceLid(p);
  underbody(p);
  const finish = structure(ctx, limb);
  const occlusion = frameOcclusion().mul(roofContact()).toVar();
  finish.colorNode = register(ctx, finish.colorNode as Node<'vec3'>).mul(occlusion);
  finish.emissiveNode = (finish.emissiveNode as Node<'vec3'>).mul(occlusion);
  mount(ctx, carrier, 'passenger car fairings', p, finish);
}
