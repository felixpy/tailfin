import { positionLocal, vec2 } from 'three/tsl';
import { disk, fixture, rounded, web } from './capsule-model-skin';
import { cast, carbon, hardChrome } from './elevator-model-yard';
import { type Paint, type Parts, dark, zinc, gun, shadow } from './room-parts';

const ventX = 1.307;
const ventY = 1.756;
const datum = 3.044;
const seam = 0.076;

function captive(p: Parts, x: number, y: number, z: number) {
  disk(p, gun, z - 0.003, 0.023, 0.005, 16, x, y);
  disk(p, hardChrome, z + 0.001, 0.016, 0.003, 16, x, y);
  disk(p, dark, z + 0.003, 0.007, 0.002, 6, x, y);
}

function ventPanel(p: Parts, paint: Paint, s: number, d: number) {
  const holeX = s * (ventX - 0.938);
  const holeY = d * (ventY - 1.616);
  const edge = (w: number, h: number, r: number, z: number, x = 0, y = 0) =>
    rounded(w, h, r, (a, b) => [x + a, y + b, z], 2);
  let prev = edge(0.916, 0.786, 0.058, 0.027);
  const strip = (coat: Paint, next: ReturnType<typeof edge>, project = false) => {
    const section = web(prev, next);
    if (project) {
      const uv = section.getAttribute('uv');
      const pos = section.getAttribute('position');
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, 1.3 * pos.getX(i) + s * 0.57, 1.3 * pos.getY(i) - d * 0.33);
    }
    p.add(coat, section);
    prev = next;
  };
  strip(paint, edge(0.916, 0.786, 0.058, 0.091));
  strip(paint, edge(0.908, 0.778, 0.053, 0.109));
  strip(paint, edge(0.898, 0.768, 0.049, 0.114));
  strip(paint, edge(0.438, 0.235, 0.05, 0.114, holeX, holeY), true);
  strip(carbon, edge(0.428, 0.225, 0.045, 0.112, holeX, holeY));
  strip(cast, edge(0.417, 0.214, 0.038, 0.123, holeX, holeY));
  strip(hardChrome, edge(0.41, 0.207, 0.035, 0.125, holeX, holeY));
  strip(cast, edge(0.381, 0.175, 0.029, 0.125, holeX, holeY));
  strip(gun, edge(0.369, 0.163, 0.021, 0.111, holeX, holeY));
  strip(dark, edge(0.365, 0.159, 0.021, 0.038, holeX, holeY));
  const vent = fixture(p, [holeX, holeY, 0]);
  vent.box(shadow, [0, 0, 0.038], [0.803, 0.398, 0.011]);
  for (let i = -2; i <= 2; i++) {
    const blade = fixture(vent, [0, i * 0.062, 0.078], d * 0.64);
    blade.box(gun, [0, 0, 0], [0.752, 0.019, 0.069], 0.004);
    blade.box(zinc, [0, 0, 0.034], [0.746, 0.017, 0.006], 0.002);
  }
  for (const x of [-0.35, 0.35]) {
    for (const y of [-0.19, 0.19]) disk(vent, dark, 0.124, 0.01, 0.002, 6, x, y);
  }
}

export function roof(p: Parts, paint: Paint) {
  const deck = fixture(p, [0, datum, seam], -Math.PI / 2);
  deck.box(gun, [0, 0, -0.036], [3.808, 4.849, 0.125], 0.029);
  for (const s of [-1, 1]) {
    for (const d of [-1, 0, 1]) {
      const leaf = fixture(deck, [s * 0.938, d * 1.616, 0]);
      leaf.box(carbon, [0, 0, 0.023], [1.864, 1.597, 0.033], 0.016);
      if (d) ventPanel(leaf, paint, s, d);
      else leaf.box(paint, [0, 0, 0.066], [1.832, 1.572, 0.096], 0.024);
      for (const x of [-0.814, 0.814]) {
        for (const y of [-0.68, 0.68]) {
          if (Math.hypot(x + s * 0.938, y + d * 1.616 - seam) > 1.117) captive(leaf, x, y, 0.114);
        }
      }
    }
    for (const d of [-1, 1]) {
      deck.box(gun, [1.558 * s, 0.31 * d, 0.117], [0.279, 0.049, 0.015], 0.006);
      deck.box(zinc, [1.558 * s, 0.31 * d, 0.125], [0.197, 0.019, 0.007], 0.003);
    }
  }
}

export function roofContact() {
  const p = positionLocal;
  const z = p.z.sub(seam).abs();
  const side = p.x.abs();
  const radial = p.xz.length();
  const base = radial.sub(1.097).abs().smoothstep(0.003, 0.097).oneMinus();
  const lip = side
    .min(side.sub(1.871).abs())
    .min(z.sub(0.808).abs())
    .min(z.sub(2.424).abs())
    .smoothstep(0.027, 0.091)
    .oneMinus();
  const grill = vec2(side.sub(ventX), z.sub(ventY))
    .abs()
    .sub(vec2(0.384, 0.184))
    .max(0)
    .length()
    .smoothstep(0.002, 0.079)
    .oneMinus();
  const mask = p.y
    .sub(datum + 0.087)
    .abs()
    .smoothstep(0.028, 0.049)
    .oneMinus();
  return base.mul(0.58).max(lip.mul(0.43)).max(grill.mul(0.55)).mul(mask).oneMinus();
}
