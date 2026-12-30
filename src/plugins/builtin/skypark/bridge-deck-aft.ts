import * as THREE from 'three/webgpu';
import { box, decal, disc, frame, identity, rail, type Finishes } from './cockpit-hardware';
import type { ShipContext } from './spec';

function legends(ctx: ShipContext) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const canvas = new OffscreenCanvas(1024, 256);
  const p = canvas.getContext('2d');
  if (!p) return;
  p.fillStyle = '#121c25';
  p.fillRect(0, 0, 1024, 256);
  p.fillStyle = identity[ctx.id].band;
  p.fillRect(0, 0, 22, 128);
  p.fillStyle = '#f4e7c9';
  p.textAlign = 'center';
  p.font = 'bold 68px Arial, sans-serif';
  p.fillText(identity[ctx.id].title + '  /  BRIDGE', 512, 88, 934);
  p.font = 'bold 44px Arial, sans-serif';
  for (const [i, text] of ['MEDICAL', 'EQUIPMENT', 'OXYGEN', 'SURVIVAL'].entries()) {
    p.fillText(text, 256 + 512 * (i % 2), 177 + 64 * Math.floor(i / 2), 465);
  }
  const map = ctx.bag.track(new THREE.CanvasTexture(canvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return ctx.bag.track(
    new THREE.MeshStandardMaterial({
      name: 'Bridge plaques',
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.41,
      roughness: 0.54,
    }),
  );
}

type Placards = ReturnType<typeof legends>;

function portlight(wall: THREE.Group, m: Finishes, x: number) {
  const p = frame(wall, [x, 1665, 307]);
  function layer(
    stock: THREE.Material,
    w: number,
    h: number,
    r: number,
    z: number,
    depth: number,
    bevel: number,
  ) {
    const a = w / 2,
      b = h / 2;
    const profile = new THREE.Shape();
    profile.moveTo(-a + r, -b);
    profile.lineTo(a - r, -b);
    profile.absarc(a - r, -b + r, r, -Math.PI / 2, 0);
    profile.lineTo(a, b - r);
    profile.absarc(a - r, b - r, r, 0, Math.PI / 2);
    profile.lineTo(-a + r, b);
    profile.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
    profile.lineTo(-a, -b + r);
    profile.absarc(-a + r, -b + r, r, Math.PI, 1.5 * Math.PI);
    const plate = new THREE.ExtrudeGeometry(profile, {
      depth,
      curveSegments: 6,
      bevelSegments: 3,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    p.add(new THREE.Mesh(plate.translate(0, 0, z), stock));
  }
  layer(m.rubber, 539, 492, 88, 0, 12, 6);
  layer(m.satin, 516, 469, 78, 12, 13, 7);
  layer(m.carbon, 457, 410, 54, 25, 8, 5);
  layer(m.rubber, 431, 384, 44, 34, 5, 2);
  layer(m.hatchGlass, 405, 358, 36, 38, 4, 1);
  for (const s of [-1, 1]) {
    for (const a of [-170, 0, 170]) {
      const fastener = (u: number, v: number) => {
        disc(p, m.liner, [u, v, 32], 9, 3, 16);
        disc(p, m.satin, [u, v, 34], 7, 4, 6);
      };
      fastener(a, s * 221);
      fastener(s * 243, a * 0.85);
    }
  }
}

function hatch(wall: THREE.Group, m: Finishes, labels: Placards) {
  box(wall, m.rubber, [0, 1310, 88], [2620, 2620, 62], 18);
  box(wall, m.fascia, [0, 1306, 133], [2512, 2598, 82], 23);
  box(wall, m.liner, [0, 1186, 171], [2130, 2364, 68], 30);
  box(wall, m.satin, [0, 1160, 208], [2010, 2298, 44], 17);
  box(wall, m.rubber, [0, 1143, 230], [1940, 2239, 43], 19);
  box(wall, m.carbon, [0, 2469, 186], [1630, 226, 62], 9);
  if (labels) decal(wall, labels, [0, 2469, 220], 1544, 193, [0, 0, 1024, 128]);
  for (const s of [-1, 1]) {
    const x = s * 470;
    box(wall, m.fascia, [x, 1136, 254], [924, 2176, 44], 9);
    box(wall, m.edge, [x, 1129, 279], [855, 2069, 31], 16);
    box(wall, m.fascia, [x, 1220, 297], [775, 1716, 23], 13);
    box(wall, m.liner, [s * 881, 1123, 305], [64, 2074, 28], 8);
    portlight(wall, m, x);
    box(wall, m.accent, [x, 1313, 314], [772, 63, 16]);
    box(wall, m.satin, [x, 200, 304], [780, 190, 36], 6);
    for (const h of [956, 1205]) {
      box(wall, m.carbon, [s * 209, h, 330], [105, 68, 68], 6);
      box(wall, m.satin, [s * 209, h, 387], [36, 43, 126], 7);
    }
    disc(wall, m.rubber, [s * 209, 1080, 437], 24, 297, 12).rotation.x = Math.PI / 2;
    for (const d of [-1, 1]) {
      disc(wall, m.satin, [s * 209, 1080 + d * 106, 437], 26, 13, 24).rotation.x = Math.PI / 2;
      disc(wall, m.carbon, [s * 209, 1080 + d * 138, 437], 27, 40, 24).rotation.x = Math.PI / 2;
    }
    for (const h of [450, 1210, 1960]) {
      box(wall, m.carbon, [s * 994, h, 253], [198, 148, 92], 7);
      disc(wall, m.satin, [s * 959, h, 311], 48, 213, 10).rotation.x = Math.PI / 2;
      disc(wall, m.accent, [s * 959, h, 311], 52, 54, 10).rotation.x = Math.PI / 2;
    }
    box(wall, m.rubber, [s * 1165, 1298, 181], [105, 2301, 44], 9);
    box(wall, m.lamp, [s * 1165, 1298, 208], [26, 2149, 16]);
    const corner = rail(wall, m.carbon, [s * 1050, 2021, 270], [s * 774, 2306, 270], 115, 88, 9);
    box(corner, m.satin, [0, 0, 47], [56, 336, 13]);
  }
  box(wall, m.liner, [0, 28, 258], [2164, 56, 196], 8);
  box(wall, m.satin, [0, 46, 324], [2136, 23, 108]);
}

function locker(wall: THREE.Group, m: Finishes, s: number, i: number, labels: Placards) {
  const g = frame(wall, [s * (2460 + 930 * i), 0, 0]);
  box(g, m.carbon, [0, 1110, 246], [913, 2180, 388], 9);
  box(g, m.fascia, [0, 1160, 438], [868, 1980, 57], 9);
  box(g, m.edge, [0, 1160, 462], [813, 1932, 39], 9);
  box(g, m.fascia, [0, 1243, 484], [735, 1578, 22], 8);
  box(g, m.rubber, [0, 1797, 495], [623, 119, 18]);
  if (labels) {
    const n = i + (s < 0 ? 0 : 2);
    decal(g, labels, [0, 1797, 507], 585, 73, [
      512 * (n % 2),
      128 + 64 * Math.floor(n / 2),
      512,
      64,
    ]);
  }
  for (let j = 0; j < 5; j++) box(g, m.liner, [0, 621 + j * 39, 498], [487, 18, 12]);
  box(g, m.carbon, [s * 225, 1157, 513], [137, 366, 49], 9);
  box(g, m.satin, [s * 225, 1157, 542], [42, 259, 41], 8);
  box(g, m.accent, [s * 225, 1229, 564], [44, 41, 9]);
  box(g, m.rubber, [0, 241, 476], [795, 103, 32]);
  for (const h of [498, 1870]) {
    box(g, m.satin, [-s * 411, h, 468], [44, 131, 42], 6);
  }
}

function serviceBank(wall: THREE.Group, m: Finishes, s: number) {
  const bank = frame(wall, [s * 4838, 0, 0]);
  box(bank, m.carbon, [0, 1245, 102], [1840, 2401, 103], 8);
  box(bank, m.fascia, [0, 1321, 159], [1612, 2116, 58], 9);
  box(bank, m.rubber, [0, 1410, 193], [1150, 1490, 22]);
  for (let i = 0; i < 14; i++) {
    box(bank, m.liner, [0, 778 + i * 96, 225], [1092, 48, 68]).rotation.x = -0.26;
  }
  for (const d of [-1, 1]) {
    const x = d * 690;
    disc(bank, m.satin, [x, 1224, 218], 40, 2112, 12).rotation.x = Math.PI / 2;
    for (const y of [370, 1132, 1885, 2231]) {
      box(bank, m.carbon, [x, y, 217], [145, 98, 137], 7);
      box(bank, m.accent, [x, y, 289], [110, 21, 11]);
    }
  }
}

export function aftBulkhead(ctx: ShipContext, body: THREE.Group, m: Finishes) {
  const wall = frame(body, [0, -1650, 2310], 0, Math.PI);
  const labels = legends(ctx);
  box(wall, m.liner, [0, 1795, 32], [11900, 3590, 64]);
  box(wall, m.carbon, [0, 3190, 119], [11890, 771, 126]);
  box(wall, m.satin, [0, 2870, 189], [11810, 38, 24]);
  hatch(wall, m, labels);
  for (const s of [-1, 1]) {
    box(wall, m.fascia, [s * 1634, 1358, 135], [554, 2697, 161], 12);
    box(wall, m.rubber, [s * 1606, 1292, 220], [274, 533, 62], 9);
    box(wall, m.carbon, [s * 1606, 1292, 254], [231, 480, 29], 6);
    box(wall, m.green, [s * 1606, 1469, 274], [135, 28, 17]);
    disc(wall, m.satin, [s * 1606, 1272, 280], 83, 37);
    disc(wall, m.rubber, [s * 1606, 1272, 302], 67, 20, 24);
    disc(wall, m.red, [s * 1606, 1272, 312], 57, 47, 16);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        disc(wall, m.rubber, [s * 1606 + a * 89, 1292 + b * 210, 269], 12, 6, 16);
        disc(wall, m.satin, [s * 1606 + a * 89, 1292 + b * 210, 273], 8, 4, 6);
      }
    for (let i = 0; i < 2; i++) locker(wall, m, s, i, labels);
    serviceBank(wall, m, s);
    box(wall, m.carbon, [s * 3332, 2471, 222], [2674, 413, 346], 12);
    box(wall, m.rubber, [s * 3332, 2400, 394], [2460, 89, 38]);
    box(wall, m.lamp, [s * 3332, 2400, 415], [2297, 31, 16]);
    for (let j = 0; j < 4; j++) {
      const x = s * (900 + 1380 * j);
      box(wall, m.fascia, [x, 3220, 186], [1347, 518, 42], 6);
      box(wall, m.carbon, [x, 3210, 209], [899, 129, 24]);
      box(wall, m.accent, [x, 3210, 224], [810, 21, 14]);
    }
  }
}
