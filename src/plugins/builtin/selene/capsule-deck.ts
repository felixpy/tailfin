import * as T from 'three/webgpu';
import { float, mix, positionLocal, uniform, vec2, vec3, vertexColor } from 'three/tsl';
import type { VehicleContext } from '@/plugins/sdk';
import type { Park } from '@/plugins/sdk/orbital/park-stops';
import { Yard, pt, polar, tau } from './ship-fabrication';
import type { CapsuleFlight } from './capsule-flight';
import { shieldDepth } from './capsule-flight';

export const berths = {
  'sky-gate': [1350, 717, 1200],
  corona: [1380, 102, 89],
  nadir: [-600, 1014, 0],
} as const satisfies Record<Park, readonly [number, number, number]>;

const enamel = 0xe5e4da,
  rim = 0xb2b3ae,
  frame = 0x555c61;
const carbon = 0x232c34,
  orange = 0xd6461b,
  bronze = 0xb8a185;

function upperWorks() {
  const y = new Yard();
  const { alloy, oxide, enamel: paint, lit } = y;
  oxide.revolve(
    carbon,
    [
      [-6.7, 0],
      [-6.7, 36],
      [-3.3, 46.7],
      [-1.4, 50],
      [-0.02, 50],
    ],
    96,
  );
  alloy.band(frame, -1.62, 50.6, 0.47, 2.2, 96);
  alloy.revolve(
    rim,
    [
      [-0.64, 49.9],
      [-0.33, 50.21],
      [0, 50.21],
      [0, 49.7],
    ],
    96,
  );
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48,
      b = a + tau / 48;
    const o = { angle: a + 0.002, span: tau / 48 - 0.004 };
    paint.revolve(
      i % 6 === 0 ? orange : enamel,
      [
        [-4.65, 43.2],
        [-3.4, 47.1],
        [-2.9, 48.9],
        [-1.87, 49.55],
      ],
      3,
      o,
    );
    alloy.revolve(
      frame,
      [
        [-1.31, 50],
        [-1.31, 50.21],
        [-0.85, 50.21],
        [-0.85, 50],
      ],
      3,
      o,
    );
    for (const angle of [a, b]) {
      alloy.bar(frame, polar(angle, 49.72, 0), polar(angle, 49.72, 1.19), 0.064);
    }
    for (const h of [0.66, 1.17]) {
      alloy.bar(bronze, polar(a, 49.72, h), polar(b, 49.72, h), 0.054);
    }
    alloy.block(carbon, polar(a, 49.58, 0.2), 0.83, 0.55, 0.4, a);
    lit.block(i % 4 === 0 ? 0xff9f46 : 0xc7fbff, polar(a, 49.52, 0.52), 0.56, 0.32, 0.31, a);
    if (i % 3 !== 0) continue;
    const angle = a + tau / 96;
    alloy.block(frame, polar(angle, 46.6, 0.33), 1.2, 4.9, 0.66, angle);
    paint.block(enamel, polar(angle, 46.6, 0.75), 1.27, 4.95, 0.27, angle);
    for (const t of [-1.88, 1.88]) {
      alloy.block(carbon, polar(angle, 46.6, 0.98, t), 1.13, 0.63, 0.42, angle);
      paint.block(orange, polar(angle, 46.6, 1.19, t), 1.13, 0.55, 0.14, angle);
    }
  }
  return y;
}

function foundation() {
  const yard = new Yard();
  yard.oxide.revolve(
    carbon,
    [
      [-16, 0],
      [-16, 33],
      [-10, 33],
      [-8, 35],
      [-6.2, 36],
      [-6.2, 0],
    ],
    96,
  );
  yard.alloy.band(frame, -7.48, 35.86, 0.42, 0.77, 96);
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32;
    yard.enamel.block(i % 8 === 0 ? orange : rim, polar(a, 33.72, -11.6), 2.86, 2.32, 8.8, a);
  }
  return yard;
}
function liftCells() {
  const y = new Yard();
  const { alloy, oxide, enamel: paint, lit } = y;
  for (const side of [-1, 1]) {
    const x = side * 48;
    const origin = pt(x, -30, 0);
    const envelope = [
      [-122, 0],
      [-121, 4.5],
      [-116, 10.7],
      [-109, 15.2],
      [-96, 19],
      [-81, 21.7],
      [-68, 22.6],
      [-55, 23.1],
      [-41, 23.52],
      [42, 23.52],
      [58, 23.1],
      [69, 22.4],
      [83, 20.6],
      [98, 17.3],
      [112, 12.2],
      [122, 6.8],
      [126, 2.4],
      [126, 0],
    ] as const;
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24;
      paint.revolve(i % 6 === 1 ? rim : i >= 12 ? 0x98a1a6 : enamel, envelope, 2, {
        origin,
        angle: a,
        span: tau / 24,
      });
    }
    paint.revolve(
      orange,
      [
        [-81, 21.78],
        [-68, 22.69],
      ],
      48,
      { origin },
    );
    paint.revolve(
      orange,
      [
        [69, 22.51],
        [83, 20.71],
      ],
      48,
      { origin },
    );
    for (const z of [-56, -41, -19, 19, 41, 56]) {
      const r = Math.abs(z) > 50 ? 23.39 : 23.87;
      alloy.band(frame, z, r, 1.12, 0.62, 48, { origin });
      alloy.band(bronze, z, r + 0.064, 0.64, 0.2, 48, { origin });
      for (const direction of [-1, 1]) {
        const a = 1.57 + direction * 0.38;
        const shoe = polar(a, r, z).add(origin);
        const top = pt(side * (Math.abs(z) > 40 ? 14 : 28), -4, z * 0.52);
        alloy.bar(frame, shoe, top, 0.66);
        alloy.bar(rim, shoe, pt(top.x, -5, top.z + 5), 0.25);
      }
    }
    const chine = pt(x + 23.2 * side, -30, 0);
    oxide.block(carbon, chine, 2.1, 6.8, 93);
    paint.block(enamel, pt(chine.x + side, -30, 0), 1.32, 4.7, 89);
    for (let j = 0; j < 39; j++) {
      const z = (j - 19) * 2.12;
      lit.block(0xffd1a1, pt(chine.x + 1.67 * side, -30, z), 0.1, 0.84, 1.36);
    }
    for (const z of [-38, 38]) {
      const fan = pt(x + 33.5 * side, -30, z);
      alloy.block(frame, pt(chine.x + 4 * side, -30, z), 9, 3.3, 4.2);
      alloy.revolve(
        carbon,
        [
          [-5, 0],
          [-5, 2.6],
          [-2, 3.9],
          [3, 3.9],
          [7, 2],
          [7, 0],
        ],
        24,
        { origin: fan },
      );
      paint.revolve(
        enamel,
        [
          [-4, 3.24],
          [-4, 4.15],
          [-2, 4.42],
          [4, 4.42],
          [6, 3.64],
          [6, 2.43],
        ],
        24,
        { origin: fan },
      );
      paint.band(orange, 0, 4.46, 1.4, 0.19, 24, { origin: fan });
    }
  }
  return y;
}

function landingSurface(ctx: VehicleContext) {
  const surface = ctx.bag.track(
    new T.MeshStandardNodeMaterial({
      name: 'Selene · arresting deck',
      roughness: 0.77,
      metalness: 0.12,
    }),
  );
  const xy = positionLocal.xy;
  const v = xy.div(2.25);
  const panel = v.fract().sub(0.5).abs().oneMinus().sub(0.5);
  const gap = panel.x.min(panel.y);
  const aa = v.fwidth().length().clamp(0.0005, 0.5);
  const groove = gap.sub(0.0045).div(aa).add(0.5).clamp();
  const grain = v.floor().dot(vec2(83.31, 24.79)).sin().mul(193.27).fract();
  const s = xy.abs(),
    r = xy.length();
  const footprint = r.fwidth().max(0.004);
  const band = (centre: number, width: number) =>
    float(width / 2)
      .sub(r.sub(centre).abs())
      .div(footprint)
      .add(0.5)
      .clamp();
  const lane = s.x.min(s.y).smoothstep(0.09, 0.16).oneMinus().mul(band(25.8, 31));
  const white = band(8.4, 0.6).max(band(25.8, 0.19)).max(band(40.1, 0.63)).max(lane);
  const signal = band(5.9, 2.54).max(band(41.45, 1.76));
  const base = mix(vec3(0.115, 0.145, 0.162), vec3(0.062, 0.08, 0.092), band(45, 11));
  const pigment = mix(mix(base, vec3(0.72, 0.74, 0.69), white), vec3(0.8, 0.092, 0.012), signal);
  const paint = pigment.mul(grain.mul(0.143).add(0.927)).mul(groove.mul(0.71).add(0.29));
  surface.colorNode = paint;
  surface.emissiveNode = paint.mul(0.17);
  const disk = new T.Mesh(ctx.bag.track(new T.CircleGeometry(49.96, 96)), surface);
  disk.receiveShadow = true;
  return disk;
}

function contact(ctx: VehicleContext) {
  const material = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const shade = uniform(0);
  material.colorNode = vec3(0.012, 0.016, 0.024);
  material.opacityNode = positionLocal.xy.length().smoothstep(0.36, 1).oneMinus().mul(shade);
  const root = new T.Mesh(ctx.bag.track(new T.PlaneGeometry(2, 2)), material);
  root.name = 'Selene · landing shadow';
  root.rotation.x = -Math.PI / 2;
  return { root, shade };
}

export function createDeck(ctx: VehicleContext) {
  const root = new T.Group();
  root.name = 'Selene · stratospheric recovery vessel';
  const platform = new T.Group();
  platform.rotation.x = -Math.PI / 2;
  function coat(name: string, metalness: number, roughness: number) {
    const mat = ctx.bag.track(new T.MeshStandardNodeMaterial({ name, metalness, roughness }));
    mat.colorNode = vertexColor().rgb;
    mat.emissiveNode = vertexColor().rgb.mul(0.14);
    return mat;
  }
  const alloy = coat('Selene · mooring spars', 0.53, 0.36);
  const painted = coat('Selene · buoyancy cells', 0.09, 0.68);
  const lit = ctx.bag.track(
    new T.MeshBasicMaterial({ name: 'Selene · recovery lights', vertexColors: true }),
  );
  const finishes = {
    alloy,
    enamel: painted,
    foil: alloy,
    blanket: painted,
    shield: painted,
    oxide: alloy,
    lit,
  };
  upperWorks().attach(ctx, platform, finishes);
  const mount = new T.Group();
  const base = new T.Group();
  base.rotation.x = -Math.PI / 2;
  const tender = new T.Group();
  mount.name = 'Approach · receiving park';
  base.name = 'Approach · seat';
  foundation().attach(ctx, base, finishes);
  liftCells().attach(ctx, tender, finishes);
  root.add(mount, base, tender);
  function select(id: Park) {
    mount.position.fromArray(berths[id]).negate();
    root.name = 'Approach · ' + id;
  }
  const shadow = contact(ctx);
  root.add(platform, shadow.root);
  platform.add(landingSurface(ctx));
  function animate(f: CapsuleFlight) {
    root.visible = f.range < 36000;
    base.visible = mount.children.length > 0;
    tender.visible = !base.visible;
    if (!root.visible) return;
    root.position.set(-f.offsetX, -f.range - shieldDepth, f.deckZ);
    lit.color.setRGB(f.landed ? 0.23 : 2.1, 2.5, f.landed ? 0.85 : 2.1);
    shadow.root.visible = f.range < 18;
    if (!shadow.root.visible) return;
    shadow.root.position.set(f.offsetX, 0.012, -f.deckZ);
    shadow.root.scale.setScalar(2.85 + f.range * 0.9);
    shadow.shade.value = 0.67 * Math.exp(-0.44 * f.range);
  }
  return { root, mount, select, animate };
}
