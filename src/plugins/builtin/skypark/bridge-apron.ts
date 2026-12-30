import * as T from 'three/webgpu';
import { box, disc, frame, rail, type Finishes } from './cockpit-hardware';
import type { ShipId } from './spec';

function leadIn(p: T.Group, m: Finishes, s: number) {
  const shoe = frame(p, [s * 2070, -1560, -5730], 0, -s * 0.057);
  box(shoe, m.liner, [0, -225, -1426], [517, 784, 3280], 36);
  box(shoe, m.edge, [0, -47, -2780], [418, 499, 5580], 26);
  box(shoe, m.carbon, [0, 216, -2805], [344, 68, 5503], 14);
  for (const dir of [-1, 1]) {
    box(shoe, m.satin, [dir * 168, 260, -2775], [41, 96, 5410], 11);
    rail(shoe, m.fascia, [dir * 144, -460, 37], [dir * 144, -219, -5235], 155, 130, 12);
  }
  for (let i = 0; i < 9; i++) {
    box(shoe, m.accent, [0, 255, -851 - i * 519], [126, 17, 348], 5);
    box(shoe, m.fascia, [0, 259, -1065 - i * 519], [287, 9, 48], 3);
  }
  box(shoe, m.liner, [0, 156, -5404], [459, 339, 481], 33);
  box(shoe, m.edge, [0, 342, -5411], [382, 74, 385], 18);
  box(shoe, m.carbon, [0, 489, -5460], [227, 293, 182], 18);
  for (let k = 0; k < 3; k++)
    box(shoe, k === 1 ? m.accent : m.edge, [0, 516 + k * 71, -5361], [172, 65, 22], 4);
  box(shoe, m.rubber, [0, 718, -5461], [335, 164, 242], 25);
  box(shoe, m.satin, [0, 718, -5333], [262, 98, 34], 8);
  box(shoe, m.liner, [0, 718, -5314], [213, 73, 9], 3);
  for (const dir of [-1, 1]) disc(shoe, m.ivory, [dir * 54, 718, -5308], 28, 8, 15);
  rail(shoe, m.fascia, [0, 294, -4774], [0, 587, -5460], 104, 122, 10);
}

function collector(p: T.Group, m: Finishes) {
  const center = frame(p, [0, 0, 380]);
  function railArc(finish: T.Material, profile: [number, number][]) {
    const values = profile.map(([r, h]) => new T.Vector2(r, h));
    center.add(new T.Mesh(new T.LatheGeometry(values, 88, Math.PI / 2, Math.PI), finish));
  }
  railArc(m.fascia, [
    [11905, -1826],
    [11905, -1500],
    [11830, -1420],
    [10235, -1420],
    [10155, -1510],
    [10155, -1830],
  ]);
  railArc(m.satin, [
    [10160, -1565],
    [10127, -1596],
    [10127, -1684],
    [10160, -1710],
  ]);
  railArc(m.edge, [
    [11805, -1418],
    [11805, -1373],
    [11630, -1373],
    [11630, -1418],
  ]);
  railArc(m.liner, [
    [11598, -1419],
    [11598, -1408],
    [10410, -1408],
    [10410, -1419],
  ]);
  for (const r of [10550, 11020, 11490])
    railArc(m.satin, [
      [r + 8, -1407],
      [r + 8, -1391],
      [r - 8, -1391],
      [r - 8, -1407],
    ]);
  for (let i = -16; i <= 16; i++) {
    const segment = frame(center, [0, 0, 0], 0, (i * Math.PI) / 32);
    box(segment, m.carbon, [0, -1390, -11049], [61, 61, 1338]);
    box(segment, m.liner, [0, -1640, -10132], [47, 336, 41]);
    box(segment, m.satin, [0, -1601, -10104], [69, 113, 42]);
    if (i % 4 === 0) {
      box(segment, m.fascia, [0, -1355, -11103], [232, 145, 1389], 27);
      box(segment, m.satin, [0, -1279, -11121], [141, 25, 1175], 8);
      box(segment, m.liner, [0, -1251, -10870], [125, 67, 359], 14);
    }
    if (i % 4 === 2 || i % 4 === -2) {
      const pickup = frame(segment, [0, -1375, -11605], -Math.PI / 2);
      disc(pickup, m.carbon, [0, 0, 71], 266, 143, 34, 245);
      disc(pickup, m.edge, [0, 0, 165], 230, 61, 34);
      disc(pickup, m.liner, [0, 0, 202], 180, 27, 30);
      disc(pickup, m.satin, [0, 0, 233], 93, 61, 24, 58);
    }
  }
  for (const s of [-1, 1]) {
    rail(center, m.fascia, [s * 1550, -1746, -5870], [s * 2170, -1645, -10370], 460, 233);
    rail(center, m.fascia, [s * 4610, -1773, -5850], [s * 7934, -1660, -6860], 500, 231);
    rail(center, m.carbon, [s * 5835, -1526, -1315], [s * 10660, -1530, -2058], 332, 197);
  }
}

function davit(p: T.Group, m: Finishes, s: number) {
  const cradle = frame(p, [s * 1973, -1567, -5590], 0, s * 0.102);
  box(cradle, m.fascia, [0, -281, -1775], [880, 714, 3816], 70);
  box(cradle, m.carbon, [0, 122, -1749], [796, 119, 3776], 21);
  for (const d of [-1, 1]) {
    const x = 284 * d;
    box(cradle, m.satin, [x, 219, -1540], [82, 77, 2812], 16);
    rail(cradle, m.edge, [x, -245, -3374], [x, 302, -4195], 162, 235, 21);
    rail(cradle, m.liner, [x, 147, -2899], [x, 357, -4098], 132, 156, 18);
    box(cradle, m.accent, [x, 197, -2976], [141, 211, 193], 22);
  }
  const axle = frame(cradle, [0, 324, -4171], 0, Math.PI / 2);
  disc(axle, m.satin, [0, 0, 0], 168, 822, 32);
  disc(axle, m.liner, [0, 0, 0], 228, 439, 35);
  for (let i = -4; i <= 4; i++) {
    disc(axle, m.satin, [0, 0, i * 38], 232, 18, 32);
  }
  for (const d of [-1, 1]) {
    disc(axle, m.red, [0, 0, 191 * d], 298, 45, 36);
    disc(axle, m.carbon, [0, 0, 376 * d], 142, 76, 22);
    disc(axle, m.edge, [0, 0, 421 * d], 81, 42, 8);
    rail(cradle, m.rubber, [d * 95, 552, -4150], [d * 95, 193, -625], 34, 36);
  }
  box(cradle, m.satin, [0, 217, -2850], [759, 79, 133], 15);
  box(cradle, m.red, [0, 247, -2850], [313, 88, 147], 9);
}

function shoulder(p: T.Group, m: Finishes, s: number) {
  const contour = new T.Shape();
  contour.moveTo(s * 5880, 5100);
  contour.lineTo(s * 7970, 6180);
  contour.lineTo(s * 13200, 7850);
  contour.lineTo(s * 20200, 7960);
  contour.quadraticCurveTo(s * 21800, 7630, s * 22000, 4140);
  contour.lineTo(s * 21100, -6600);
  contour.lineTo(s * 5930, -6600);
  contour.closePath();
  const shell = new T.ExtrudeGeometry(contour, {
    depth: 705,
    curveSegments: 8,
    bevelThickness: 98,
    bevelSize: 84,
    bevelSegments: 2,
  });
  shell.rotateX(-Math.PI / 2).translate(0, -2383, 0);
  p.add(new T.Mesh(shell, m.edge));
  const deck = frame(p, [s * 13400, -1579, -4080], 0, s * 0.141);
  box(deck, m.fascia, [0, 0, 0], [13200, 41, 5449], 9);
  box(deck, m.carbon, [0, 33, -2028], [13162, 41, 253], 7);
  box(deck, m.accent, [0, 57, -2028], [13106, 17, 117]);
  for (const sign of [-1, 1]) {
    box(deck, m.satin, [0, 46, sign * 770], [12580, 97, 128]);
    box(deck, m.liner, [0, 101, sign * 770], [12560, 26, 69]);
  }
  for (let k = -2; k <= 2; k++) {
    const foot = frame(deck, [k * 2400, 46, 0]);
    box(foot, m.liner, [0, -11, 0], [57, 39, 3876]);
    for (const a of [-1, 1]) {
      box(foot, m.satin, [0, 53, a * 770], [228, 122, 224]);
      box(foot, m.carbon, [0, 127, a * 770], [146, 41, 151]);
    }
  }
  const skid = frame(deck, [s * 2100, 0, 0]);
  box(skid, m.carbon, [0, 120, 0], [1731, 239, 2135], 63);
  box(skid, m.edge, [0, 283, 0], [1553, 271, 1953], 84);
  box(skid, m.fascia, [0, 433, 0], [1298, 81, 1699], 36);
  for (const a of [-1, 1]) {
    box(skid, m.liner, [0, 319, a * 935], [836, 110, 118], 17);
    box(skid, m.accent, [0, 448, a * 650], [1243, 66, 125], 7);
  }
}

function serviceWing(p: T.Group, m: Finishes, s: number) {
  const side = frame(p, [s * 6000, -1825, -4140]);
  box(side, m.liner, [s * 3260, -185, 0], [6790, 298, 6556], 25);
  box(side, m.fascia, [s * 3260, -15, 0], [6750, 58, 6487], 19);
  for (const x of [6610, 7580, 8560]) box(side, m.satin, [s * x, -91, 0], [128, 218, 6610], 16);
  for (let k = -21; k <= 21; k++) {
    box(side, m.carbon, [s * 7590, 6, k * 151], [1902, 42, 88]);
  }
  const post = (z: number) => {
    const point = frame(side, [s * 8550, 0, z]);
    box(point, m.carbon, [0, 71, 0], [145, 208, 153], 14);
    box(point, m.satin, [0, 597, 0], [74, 967, 76], 16);
    box(point, m.red, [0, 922, 0], [82, 143, 85]);
    box(point, m.liner, [0, 1065, 0], [111, 94, 108], 20);
  };
  for (let k = -2; k <= 2; k++) post(1530 * k);
  for (const y of [519, 1067]) {
    disc(side, y === 519 ? m.satin : m.red, [s * 8550, y, 0], y === 519 ? 23 : 38, 6218, 14);
    for (const a of [-1, 1])
      rail(side, m.satin, [s * 7091, y, a * 3060], [s * 8540, y, a * 3060], 51, 51, 11);
  }
  for (const a of [-1, 1]) {
    box(side, m.satin, [s * 7100, 525, a * 3060], [71, 1125, 71], 14);
    rail(side, m.carbon, [s * 6260, -363, a * 2870], [s * 8390, -72, a * 2870], 131, 142, 12);
  }
}

export function apron(p: T.Group, m: Finishes, id: ShipId) {
  if (id === 'corona') collector(p, m);
  for (const s of [-1, 1]) {
    if (id === 'sky-gate') {
      leadIn(p, m, s);
      shoulder(p, m, s);
    }
    if (id === 'nadir') {
      davit(p, m, s);
      serviceWing(p, m, s);
    }
  }
}
