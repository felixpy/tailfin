import * as T from 'three/webgpu';
import { ink, rubber, type Kit } from './furniture-kit';

type Profile = [radius: number, y: number, pigment: number];
const clay = 0xb34425;
const glaze: Profile[] = [
  [0.0418, 0.007, 0x693525],
  [0.0455, 0.009, 0x9a371f],
  [0.0466, 0.01, 0xb04424],
  [0.047, 0.013, clay],
  [0.0473, 0.0204, clay],
  [0.04742, 0.0207, 0xd5bf94],
  [0.04772, 0.0274, 0xe4d0ad],
  [0.04769, 0.02765, clay],
  [0.04798, 0.0343, clay],
  [0.04808, 0.0346, 0xd8bc97],
  [0.04818, 0.0369, 0xe5d0a9],
  [0.04813, 0.0372, clay],
  [0.04889, 0.052, 0xb84121],
  [0.0501, 0.075, 0xba4424],
  [0.0513, 0.095, 0xc74825],
  [0.0518, 0.105, 0xc74b29],
  [0.05194, 0.108, 0xab3d20],
  [0.05194, 0.1083, 0xe0c298],
  [0.0518, 0.1095, 0xedd3b0],
  [0.051, 0.1112, 0xf8e4c6],
  [0.0498, 0.1121, 0xf6e5ce],
  [0.0486, 0.11225, 0xecddc7],
  [0.0473, 0.1118, 0xe9d6b6],
  [0.0463, 0.1105, 0xe7d4b8],
  [0.046, 0.108, 0xe8d6ba],
  [0.04573, 0.101, 0xd8c3a4],
  [0.04562, 0.099, 0xd5bd9d],
  [0.04559, 0.0986, 0xc09e73],
  [0.04555, 0.0982, 0xceaf8a],
  [0.0454, 0.094, 0xc6a580],
  [0.04514, 0.091, 0xa57853],
  [0.0447, 0.084, 0x543c2e],
];

function stoneware() {
  const g = new T.LatheGeometry(
    glaze.map(([x, y]) => new T.Vector2(x, y)),
    88,
  );
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const colors = new Float32Array(p.count * 3);
  const c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const ring = i % glaze.length;
    const theta = uv.getX(i) * 2 * Math.PI;
    const variation =
      0.45 * Math.sin(9 * theta) + 0.29 * Math.cos(5 * theta) + 0.26 * Math.sin(21 * theta);
    const wave = Math.sin(3 * theta) * 0.34 + Math.cos(2 * theta + 1.6) * 0.39 + variation * 0.27;
    const y = p.getY(i);
    const tide = ring >= 26 && ring <= 28;
    const drift = tide ? 0.42 * wave + 0.58 * Math.cos(theta) - 0.32 : wave * 0.26;
    const radius = 1 + wave * 0.0034 * T.MathUtils.smoothstep(y, 0.009, 0.024);
    p.setXYZ(
      i,
      p.getX(i) * radius,
      y + 0.0016 * drift * (y > 0.105 ? 0.32 : 1),
      p.getZ(i) * radius,
    );
    c.setHex(glaze[ring]![2]);
    if (tide) c.lerp(new T.Color(0xdbc5a7), 0.49 + 0.41 * Math.cos(theta - 1.1));
    c.multiplyScalar(1 + 0.035 * variation).toArray(colors, 3 * i);
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  const a = new T.Vector3(),
    b = new T.Vector3();
  for (let i = 0; i < glaze.length; i++) {
    const j = n.count - glaze.length + i;
    a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize();
    for (const k of [i, j]) n.setXYZ(k, a.x, a.y, a.z);
  }
  return g;
}

function handle() {
  const arc = new T.CatmullRomCurve3([
    new T.Vector3(0.0471, 0.086, 0),
    new T.Vector3(0.061, 0.088, 0),
    new T.Vector3(0.079, 0.086, 0),
    new T.Vector3(0.086, 0.073, 0),
    new T.Vector3(0.083, 0.051, 0),
    new T.Vector3(0.071, 0.036, 0),
    new T.Vector3(0.055, 0.03, 0),
    new T.Vector3(0.0443, 0.026, 0),
  ]);
  const g = new T.TubeGeometry(arc, 36, 0.007, 20);
  const p = g.getAttribute('position');
  const u = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const t = u.getX(i);
    const join = Math.exp(-((Math.min(t, 1 - t) / 0.067) ** 2));
    const v = arc.getPointAt(t);
    const q = new T.Vector3()
      .fromBufferAttribute(p, i)
      .sub(v)
      .multiplyScalar(0.94 + 0.93 * join)
      .add(v);
    const z = q.z * 1.22;
    const root = q.y > 0.057 ? 0.048 : 0.0452;
    const x = T.MathUtils.lerp(q.x, Math.sqrt(root * root - z * z), join);
    p.setXYZ(i, x, q.y, z);
  }
  g.computeVertexNormals();
  return g;
}

export function mug(k: Kit, height: number) {
  k.at([0.374, height, 0.833], [0, 0.39, 0], () => {
    k.round(rubber, [0, 0.0045, 0], 0.043, 0.009, 'matte', 'y', 0.0445, 64);
    k.round(ink, [0, 0.0054, 0], 0.0442, 0.0018, 'matte', 'y', 0.0446, 64);
    k.part(stoneware(), 0xffffff, 'glaze');
    k.part(handle(), 0xb04728, 'glaze');
    const liquid = new T.LatheGeometry(
      [
        new T.Vector2(0.0455, 0.0909),
        new T.Vector2(0.045, 0.0905),
        new T.Vector2(0.044, 0.0894),
        new T.Vector2(0.042, 0.0891),
        new T.Vector2(0.039, 0.089),
        new T.Vector2(0, 0.089),
      ],
      88,
    );
    k.part(liquid, 0x2c1309, 'coffee');
  });
}
