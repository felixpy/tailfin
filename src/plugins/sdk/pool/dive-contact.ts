import type { Vector3 } from 'three/webgpu';

export type EntryPart = 'hands' | 'feet' | 'head' | 'body';

const samples: readonly (readonly [EntryPart, number, number, number])[] = [
  ['hands', 0.056, 1.2917, -0.0461],
  ['hands', 0.0569, 1.2889, -0.041],
  ['hands', 0.0335, 1.2682, -0.0985],
  ['hands', 0.0401, 1.2578, -0.0308],
  ['hands', 0.0454, 1.2032, -0.1592],
  ['body', 0.1656, 0.747, -0.0954],
  ['head', 0, 0.711, -0.1625],
  ['body', 0.1615, 0.5163, 0.1147],
  ['body', 0.106, 0.4959, 0.1251],
  ['body', 0.0199, 0.4687, 0.1294],
  ['body', 0.0616, 0.0289, 0.134],
  ['body', 0.0931, 0.0269, 0.1313],
  ['body', 0.1287, -0.1748, -0.1003],
  ['body', 0.1019, -0.2364, -0.1104],
  ['body', 0.0695, -0.2979, -0.1111],
  ['feet', 0.0127, -0.8779, 0.0795],
  ['feet', 0.0433, -0.8919, 0.0719],
  ['feet', 0.0767, -0.9666, 0.0389],
  ['feet', 0.0662, -0.9802, 0.0389],
  ['feet', 0.0479, -1.0354, 0.0129],
  ['feet', 0.0936, -1.0437, 0.0005],
  ['feet', 0.0246, -1.0893, -0.0178],
  ['feet', 0.0524, -1.0936, -0.0268],
  ['feet', 0.0314, -1.0989, -0.0343],
];

export const entryReach = Math.max(...samples.map(([, , y]) => y));
export const contactRadius = Math.max(...samples.map(([, x, y, z]) => Math.hypot(x, y, z)));

export function surfacePoint(pitch: number, roll: number, point: Vector3): EntryPart {
  const sr = Math.sin(roll),
    cr = Math.cos(roll);
  const sp = Math.sin(pitch),
    cp = Math.cos(pitch);
  const side = Math.abs(sr) < 1e-9 ? 0 : -Math.sign(sr);
  let part: EntryPart = 'body';
  point.y = Infinity;
  for (const [name, width, y, z] of samples) {
    const x = side * width;
    const upright = y * cp - z * sp;
    const height = x * sr + upright * cr;
    if (height < point.y) {
      point.set(x * cr - upright * sr, height, y * sp + z * cp);
      part = name;
    }
  }
  return part;
}
