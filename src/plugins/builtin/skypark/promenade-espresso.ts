import * as T from 'three/webgpu';
import { mix, texture, vec2, vec3 } from 'three/tsl';
import type { ShipContext } from './spec';
import { lathed, type Kit, type Stock } from './promenade-furniture-kit';
import { brewCup, coffeeCup, ledge } from './promenade-tea';

const roast: Stock = [0x724024, 0.18, 0];
const liquidLevel = 0.076;
const lip = 0.042;
const { smoothstep } = T.MathUtils;

export function pouredCoffee(b: Kit, cx: number, h: number, z: number, radial: number) {
  const meniscus = lathed(
    [
      [lip, liquidLevel + 0.00182],
      [0.0407, liquidLevel + 0.00052],
      [0.038, liquidLevel],
      [0, liquidLevel],
    ],
    radial,
  );
  b.add(roast, meniscus.translate(cx, h, z));

  const fresh = h === brewCup.top;
  const beads = fresh
    ? ([[-0.018, 0.052, 0.00156]] as const)
    : ([
        [0.048, 0.025, 0.00252],
        [0.053, 0.024, 0.00093],
      ] as const);
  for (const [x, d, r] of beads) {
    const radius = Math.hypot(x, d);
    const pitch = Math.atan2(0.009, 0.028);
    const top = h + 0.009 + (radius - 0.049) * Math.tan(pitch);
    const bead = new T.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.61);
    b.add(
      [0x9a5826, 0.18, 0],
      bead
        .scale(0.88, 0.386, 1.24)
        .rotateX(-pitch)
        .rotateY(Math.atan2(x, d))
        .translate(cx + 0.005 + x, top, z + d),
    );
  }
}

function crema(ctx: ShipContext) {
  const width = 192;
  const field = new Uint8ClampedArray(width * width * 2);
  let seed = 31747;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let j = 0; j < width; j++)
    for (let i = 0; i < width; i++) {
      const x = ((i + 0.5) * 2) / width - 1,
        y = ((j + 0.5) * 2) / width - 1;
      const r = Math.sqrt(x * x + y * y);
      if (r > 1.014) continue;
      const u = x + 0.026 * Math.sin(14 * y + 3 * x) + 0.015 * Math.cos(32 * x + 9 * y);
      const v = y + 0.032 * Math.cos(15 * x - 5 * y) + 0.014 * Math.sin(33 * y - 9 * x);
      const a = Math.atan2(v, u) + 4.2 * r;
      const fold = Math.sin(a) * 1.8 + Math.cos(a * 3 + 2 * u) + 0.71 * Math.sin(22 * r + 3 * a);
      const noise = (random() - 0.5) * 0.107;
      const jet = Math.hypot(Math.abs(u - 0.005 / lip) - 0.022 / lip, v + 0.004 / lip);
      const streak = Math.sin(v * 13.8 + Math.cos(u * 7.3) * 1.31 + fold * 0.37);
      const fresh =
        0.548 +
        0.047 * fold +
        0.106 * streak +
        noise -
        (0.32 - 0.122 * x) * (1 - smoothstep(jet, 0, 0.224)) +
        0.087 * (1 - smoothstep(Math.abs(jet - 0.22), 0, 0.111));
      const whorl = r + 0.074 * fold + 0.077 * Math.cos(a + 2.18) + noise;
      const rim = smoothstep(r, 0.822, 0.994);
      const old = smoothstep(whorl, 0.737, 0.878) * (0.427 + 0.093 * fold + noise);
      const k = (j * width + i) * 2;
      field[k] = Math.max(0.069, fresh + 0.166 * rim) * 255;
      field[k + 1] = (old + 0.286 * rim + 0.022) * 255;
    }
  for (let k = 0; k < 215; k++) {
    const channel = k % 2;
    const angle = random() * Math.PI * 2;
    const reach = 89 - (channel ? 20 : 72) * random() ** 3;
    const x = Math.round(width / 2 + Math.cos(angle) * reach);
    const y = Math.round(width / 2 + Math.sin(angle) * reach);
    const size = 0.69 + random() ** 4 * 2.48;
    for (let j = -4; j <= 4; j++)
      for (let i = -4; i <= 4; i++) {
        const r = Math.sqrt(i * i + j * j) / size;
        const offset = ((y + j) * width + x + i) * 2 + channel;
        const tint = field[offset]!;
        if (tint < 26 || r > 1.2) continue;
        field[offset] =
          tint * (0.09 + 0.91 * smoothstep(r, 0.29, 0.79)) +
          56 * (1 - smoothstep(Math.abs(r - 0.891), 0, 0.252));
      }
  }
  const map = ctx.bag.track(
    new T.DataTexture(new Uint8Array(field.buffer), width, width, T.RGFormat),
  );
  map.name = 'Nadir · espresso crema';
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

export function pour(
  ctx: ShipContext,
  q: T.Node<'vec4'>,
  fresh: T.Node<'float'>,
  seated: T.Node<'float'>,
  up: T.Node<'float'>,
) {
  const center = mix(vec2(coffeeCup.x, coffeeCup.z), vec2(brewCup.x, brewCup.z), fresh);
  const h = q.y.sub(mix(ledge.top, brewCup.top, fresh));
  const d = q.xz.sub(center).add(vec2(0.005, 0));
  const edge = d.length();
  const cover = h
    .sub(liquidLevel)
    .abs()
    .step(0.0022)
    .oneMinus()
    .mul(edge.step(lip).oneMinus())
    .mul(up.smoothstep(0.1, 0.33))
    .mul(fresh.add(seated));
  const foam = texture(crema(ctx), d.div(2 * lip).add(0.5));
  const amber = mix(foam.g, foam.r, fresh);
  const tone = mix(vec3(0.28, 0.161, 0.128), vec3(4.386, 7.23, 7.1), amber);
  const sip = h.sub(0.0821).add(d.x.mul(0.062)).add(d.x.mul(228).sin().mul(0.00039)).abs();
  const stain = sip
    .smoothstep(0.00026, sip.fwidth().add(0.00121))
    .oneMinus()
    .mul(edge.sub(0.0421).abs().smoothstep(0.0006, 0.0014).oneMinus())
    .mul(d.y.smoothstep(-0.034, 0.025).oneMinus())
    .mul(d.x.mul(186).sin().add(amber).smoothstep(-0.41, 0.68))
    .mul(amber.add(0.025))
    .mul(seated);
  return {
    tint: mix(vec3(1), tone, cover).mul(vec3(0.24, 0.56, 0.715).mul(stain).oneMinus()),
    froth: amber.mul(cover),
  };
}
