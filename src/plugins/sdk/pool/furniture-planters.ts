import * as T from 'three/webgpu';
import { planterRadius, plinth } from './gallery-plan';
import { cuticle } from './leaf-cuticle';
import { circle, Parts, patch, type Point } from './furniture-parts';

const { sin, cos, PI } = Math;
const soil = 0.467;

function blade(
  k: Parts,
  base: Point,
  angle: number,
  age: number,
  height: number,
  lily: boolean,
  scale = 1,
) {
  const dx = cos(angle),
    dz = sin(angle);
  const smooth = T.MathUtils.smoothstep;
  const againstPillar = lily && base[1] === plinth;
  const local = (r: number, y: number, b: number): Point => {
    const x = scale * (dx * r - dz * b);
    const z = scale * (dz * r + dx * b);
    const reach = againstPillar && x > 0 ? 0.207 * Math.tanh(x / 0.207) : x;
    return [reach, y, z];
  };
  const phase = 3 * angle + age * 1.3;
  const spread = (lily ? 0.079 : 0.101) + 0.128 * age + 0.021 * cos(phase);
  const shoulder = height * ((lily ? 0.51 : 0.567) - 0.247 * age);
  const root = (lily ? 0.025 : 0.033) + 0.048 * age;
  const origin: Point = [base[0], base[1] + (lily ? 0.396 : soil - 0.013), base[2]];
  const stemRadius = lily ? 0.0095 : 0.015;
  const petiole = patch(6, 5, (u, v) => {
    if (v === 1) return local(spread, shoulder, 0);
    const t = (v * 5) / 4;
    const radius = stemRadius * (1 - 0.655 * t);
    const r = root + (spread - root) * (0.43 * t + 0.57 * t * t);
    return local(r + radius * sin(u * circle), shoulder * t, radius * cos(u * circle));
  });
  const stalk = petiole.getAttribute('uv');
  const axial: number[] = [];
  for (let i = 0; i < stalk.count; i++) {
    const s = (0.28 + 0.66 * stalk.getY(i)) * (0.86 + 0.14 * cos(circle * stalk.getX(i)));
    axial.push(1.07 * s, s, 0.91 * s);
  }
  petiole.setAttribute('color', new T.Float32BufferAttribute(axial, 3));
  k.add('leaf', 0x729049, cuticle(petiole, 'stalk'), origin);

  const open = smooth(age, 0, 0.143);
  const width =
    ((lily ? 0.08 : 0.106) + 0.029 * age) * (1 + 0.19 * sin(phase)) * (0.68 + 0.32 * open);
  const length = (lily ? 0.129 : 0.161) + (lily ? 0.217 : 0.312) * age;
  const rise = height * ((lily ? 0.459 : 0.458) - (lily ? 0.561 : 0.437) * age);
  const bow = scale * ((lily ? 0.066 : 0.058) + age * 0.113);
  const rows = scale < 1 ? 12 : lily ? 17 : 24;
  const part = !lily && age > 0.45 ? Math.sign(cos(angle * 5)) : 0;
  const nick = Math.round(rows * (0.54 + 0.214 * sin(angle * 3.4)));
  const leaf = patch(scale < 1 ? 4 : lily ? 6 : 8, rows, (u, t) => {
    if (t === 0) return local(spread, shoulder, (2 * u - 1) * stemRadius * 0.345);
    if (t === 1) return local(spread + length, shoulder + rise, 0);
    const flank = 2 * u - 1;
    const crest = sin(t * PI);
    const taper = lily ? crest ** 0.766 * (1.019 - 0.124 * t) : crest ** 0.552 * (1.04 - 0.081 * t);
    const asymmetry = sin(angle * 2 + t * 4.3);
    const edge = sin(t * 19 + phase) + 0.31 * sin(t * 31 - angle);
    const notch = part && flank === part && Math.round(t * rows) === nick ? 0.137 : 0;
    const b = flank * width * taper * (1 + 0.078 * flank * asymmetry + 0.024 * edge - notch);
    const slope = rise + cos(t * PI) * PI * bow;
    const twist = 0.526 * sin(angle + t * 2.56) + 0.148 * sin(phase - t * 4.6);
    const fold =
      Math.abs(b) * (0.53 + 0.43 * (1 - open) - 0.477 * Math.abs(flank)) +
      twist * b +
      edge * b * flank * 0.067;
    const offset = fold / Math.hypot(length, slope);
    return local(
      spread + length * t - offset * slope,
      shoulder + t * rise + crest * bow + offset * length,
      b + crest * width * 0.18 * asymmetry,
    );
  });
  const uv = leaf.getAttribute('uv');
  const colors: number[] = [];
  for (let i = 0; i < uv.count; i++) {
    const t = uv.getY(i);
    if (t === 1) uv.setX(i, 0.5);
    const u = uv.getX(i);
    const rim = Math.abs(2 * u - 1) ** 5;
    const gain =
      0.49 +
      0.59 * smooth(t, 0, 0.78) +
      0.081 * sin(phase + t * 8 + u) +
      0.097 * sin(5 * angle + u * 4) +
      0.13 * rim;
    const yellow = 0.085 * rim + 0.15 * smooth(t, 0.87, 1) * age;
    colors.push(gain + yellow, gain, gain * (0.98 - yellow));
  }
  leaf.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mature = new T.Color(lily ? 0x366444 : 0x466e51).lerp(
    new T.Color(lily ? 0x5b863f : 0x5e8048),
    0.5 + 0.5 * sin(phase),
  );
  const color = mature.lerp(new T.Color(lily ? 0x799d4d : 0x81a653), 1 - smooth(age, 0, 0.34));
  k.add('leaf', color, cuticle(leaf, lily ? 'lily' : 'paddle', phase), origin);
}

function basalShoots(k: Parts, [x, y, z]: Point, phase: number, lily: boolean) {
  const root: Point = [x - 0.072 * Math.sign(x), y, z + 0.057 * cos(phase)];
  for (let i = 0; i < 4; i++) {
    const angle = phase + 1.31 + 2.4 * i;
    blade(k, root, angle, 0.31 + 0.157 * i, 0.619 + 0.074 * sin(angle), lily, 0.61);
  }
}

export function peaceLily(k: Parts, base: Point, phase: number) {
  for (let i = 0; i < 15; i++) {
    const angle = phase + 2.39996 * i + 0.19 * sin(phase + i * 3.1);
    const height = 1.217 + 0.133 * cos(4 * angle) + 0.054 * sin(phase);
    blade(k, base, angle, i / 14, height, true);
  }
  basalShoots(k, base, phase, true);
}

function pot(k: Parts, base: Point, phase: number) {
  const profile = [
    [0.184, 0, 0],
    [0.183, 0.027, 0],
    [0.201, 0.032, 0],
    [0.218, 0.048, 0],
    [0.224, 0.066, 0.44],
    [0.241, 0.125, 1],
    [planterRadius, 0.302, 1],
    [planterRadius, 0.379, 1],
    [0.253, 0.431, 0.6],
    [0.248, 0.449, 0],
    [0.244, 0.454, 0],
    [0.241, 0.469, 0],
    [0.245, 0.485, 0],
    [0.248, 0.491, 0],
    [0.249, 0.502, 0],
    [0.244, 0.509, 0],
    [0.225, 0.509, 0],
    [0.219, 0.504, 0],
    [0.218, 0.495, 0],
    [0.221, 0.452, 0],
  ] as const;
  const body = patch(144, profile.length - 1, (u, t) => {
    const [r, y, weight] = profile[Math.round(t * (profile.length - 1))]!;
    const a = u * circle;
    const radius = r - weight * 0.0056 * (0.5 + 0.5 * cos(36 * a)) ** 2;
    return [radius * sin(a), y, radius * cos(a)];
  });
  const uv = body.getAttribute('uv');
  const colors: number[] = [];
  for (let i = 0; i < uv.count; i++) {
    const angle = uv.getX(i) * circle;
    const row = Math.round(uv.getY(i) * (profile.length - 1));
    const [, y, weight] = profile[row]!;
    const wash =
      1 + 0.049 * sin(19 * angle + phase + 5 * y) + 0.024 * sin(31 * angle - phase - 3 * y);
    const gain =
      (row === 19 ? 0.37 : 0.67 + 0.39 * y) * (1 - 0.128 * weight * cos(36 * angle)) * wash;
    const rim = row >= 14 && row < 18 ? 0.19 : 0;
    colors.push(gain + rim, gain + rim * 0.31, gain + rim * 0.2);
  }
  body.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  k.add('ceramic', 0x64a397, body, base);
  k.turned(
    'metal',
    0xb58a50,
    base,
    [
      [0.184, 0.005],
      [0.189, 0.008],
      [0.189, 0.021],
      [0.184, 0.025],
    ],
    64,
  );
  k.turned(
    'metal',
    0xbb9357,
    base,
    [
      [0.242, 0.46],
      [0.244, 0.462],
      [0.244, 0.467],
      [0.241, 0.469],
    ],
    64,
  );
  k.add('metal', 0x51483c, new T.CircleGeometry(0.184, 64).rotateX(PI / 2), base);
  soilBed(k, base, phase, 0.222, soil);
}

export function soilBed(k: Parts, base: Point, phase: number, radius: number, level: number) {
  const earth = patch(36, 7, (u, t) => {
    const theta = -circle * u;
    const r = radius * t;
    const grit = sin(theta * 13 + 38 * t) * sin(theta * 28 - 71 * t);
    return [r * sin(theta), level + 0.005 * t * (1 - t) * 4 * grit, r * cos(theta)];
  });
  const top = earth.getAttribute('uv');
  const tint: number[] = [];
  for (let i = 0; i < top.count; i++) {
    const r = top.getY(i);
    const value = (0.33 + 0.52 * sin(PI * r)) * (0.89 + 0.33 * sin(i * 79.62 + phase));
    tint.push(value, value * 0.91, value * 0.79);
  }
  earth.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  k.add('earth', 0x4c382b, earth, base);
  for (let i = 1; i <= 24; i++) {
    const theta = i * 2.39996 + phase;
    const r = (radius - 0.016) * Math.sqrt((i + 0.3 * sin(4 * i)) / 25);
    const chip = new T.IcosahedronGeometry(0.014 + 0.005 * sin(i * 9));
    chip.scale(0.63, 0.43, 1).rotateY(theta * 3);
    k.add('earth', i % 4 === 0 ? 0x70503a : 0x3e2b20, chip, [
      base[0] + r * cos(theta),
      base[1] + level,
      base[2] + r * sin(theta),
    ]);
  }
}

export function planter(k: Parts, x: number, z: number, scale: number) {
  k.contact([x, 0, z], 1.12, 1.12, 0.43);
  k.contact([x, 0, z], 0.62, 0.62, 0.88);
  const phase = x + z * 2;
  pot(k, [x, 0, z], phase);
  for (let i = 0; i < 11; i++) {
    const angle = phase + 2.39996 * i + 0.11 * sin(i * 4 + phase);
    blade(k, [x, 0, z], angle, i / 10, scale * (1.566 + 0.145 * sin(angle * 4)), false);
  }
  basalShoots(k, [x, 0, z], phase, false);
}
