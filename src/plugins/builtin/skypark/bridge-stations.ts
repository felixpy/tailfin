import * as THREE from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import { desk } from './bridge-footings';
import { structure } from './bridge-station-frame';
import { stationDisplays } from './bridge-stations-screens';
import { instrumentPod } from './bridge-station-watch';
import { comms, headset } from './bridge-headset';
import { box, decal, frame, identity, knob, rail, screw, type Finishes } from './cockpit-hardware';
import type { ShipContext } from './spec';

type Panel = THREE.MeshStandardMaterial;

const legends = [
  'ESC F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 DEL INS / * -',
  '~ 1 2 3 4 5 6 7 8 9 0 - + BS 7 8 9 +',
  'TAB Q W E R T Y U I O P [ ] | 4 5 6 CL',
  'CAP A S D F G H J K L : " RTN UP 1 2 3 #',
  'SH Z X C V B N M , . ? SH LT RT * 0 . GO',
  'CTL ALT _ _ _ _ _ _ _ _ ALT CTL DN END VHF HF RX TX',
].map((row) => row.split(' '));

function paint(ctx: ShipContext) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Cannot initialize bridge station labels');
  const ship = identity[ctx.id];
  c.fillStyle = '#14202a';
  c.fillRect(0, 0, 1024, 1024);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const index of [0, 1]) {
    const x = 256 + index * 512;
    c.fillStyle = ship.band;
    c.fillRect(x - 256, 0, 512, 12);
    c.fillStyle = '#e9e0cf';
    c.font = 'bold 61px monospace';
    const duty = {
      'sky-gate': ['PORT BAY', 'STBD BAY'],
      corona: ['PORT BUS', 'STBD BUS'],
      nadir: ['DATUM AGL', 'VERT RATE'],
    };
    c.fillText(duty[ctx.id][index]!, x, 67, 444);
    c.fillStyle = '#9fbfce';
    c.font = 'bold 32px monospace';
    c.fillText(index === 0 ? 'NAVIGATION' : 'ENGINEERING', x, 130);
    c.fillStyle = '#1e2b36';
    c.fillRect(x - 252, 542, 504, 220);
    c.font = 'bold 26px monospace';
    c.fillStyle = '#e2e5e2';
    const labels = index ? ['BUS A', 'BUS B', 'LOAD', 'AUX'] : ['HDG', 'RANGE', 'GAIN', 'BRT'];
    for (const [i, text] of labels.entries()) {
      const u = x - 180 + i * 120;
      c.fillText(text, u, 580);
      for (let k = -5; k <= 5; k++) {
        c.save();
        c.translate(u, 669);
        c.rotate(k * 0.42);
        c.fillRect(-2, -53, 4, k % 5 === 0 ? 14 : 7);
        c.restore();
      }
    }
  }
  for (const [i, row] of legends.entries()) {
    for (const [j, name] of row.entries()) {
      c.font = name.length > 1 ? 'bold 23px monospace' : 'bold 32px monospace';
      c.fillText(name, 28 + j * 56, 793 + i * 41);
    }
  }
  const map = ctx.bag.track(new THREE.CanvasTexture(canvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return ctx.bag.track(
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.75,
      roughness: 0.52,
      envMapIntensity: 0.12,
    }),
  );
}

function monitor(
  p: THREE.Group,
  m: Finishes,
  panel: Panel,
  w: number,
  h: number,
  rect: readonly [number, number, number, number],
) {
  box(p, m.fascia, [0, 0, -54], [w + 74, h + 91, 113], 31);
  box(p, m.rubber, [0, 0, 0], [w + 58, h + 75, 35], 15);
  box(p, m.carbon, [0, 0, 15], [w + 41, h + 57, 17], 8);
  box(p, m.rubber, [0, 6, 23], [w + 12, h + 12, 9], 4);
  decal(p, panel, [0, 6, 28], w, h, rect);
  box(p, m.liner, [0, h / 2 + 36, 17], [w + 78, 20, 108], 9);
  for (const s of [-1, 1]) {
    box(p, m.satin, [s * (w / 2 + 24), 0, 17], [4, h + 23, 7], 2);
    for (const v of [-1, 1]) screw(p, m, s * (w / 2 + 13), v * (h / 2 + 12), 24);
  }
  for (let i = -4; i <= 4; i++) {
    const x = i * 43;
    box(p, m.rubber, [x, -h / 2 - 12, 26], [36, 18, 12], 3);
    box(p, i === -4 ? m.green : m.fascia, [x, -h / 2 - 11, 33], [22, 5, 2]);
  }
}

function keyboard(p: THREE.Group, m: Finishes, sheet: Panel) {
  const bed = frame(p, [0, -838, 247], -1.47);
  box(bed, m.carbon, [0, 0, -9], [564, 242, 47], 19);
  box(bed, m.rubber, [0, 10, 13], [534, 190, 11], 5);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 18; col++) {
      if (row === 5 && col > 2 && col < 10) continue;
      const space = row === 5 && col === 2;
      const x = -239 + col * 27 + (col > 13 ? 18 : 0) + (space ? 94.5 : 0);
      const y = 83 - row * 27 - (row > 0 ? 10 : 0);
      const w = space ? 211 : 24;
      const key =
        row === 0
          ? m.fascia
          : col === 17 && row === 4
            ? m.accent
            : col === 0 || col > 13
              ? m.satin
              : m.carbon;
      box(bed, key, [x, y, 24], [w, 23, 13]);
      if (!space) decal(bed, sheet, [x, y, 31], 19, 14, [col * 56 + 2, 774 + row * 41, 52, 38]);
    }
  }
  box(bed, m.liner, [0, -102, 16], [524, 29, 24], 10);
}

function avionics(p: THREE.Group, m: Finishes, sheet: Panel, side: number) {
  box(p, m.liner, [side * 723, -854, 51], [494, 60, 251], 14);
  const bank = frame(p, [side * 723, -808, 68], -1.32);
  box(bank, m.fascia, [0, 0, -17], [509, 264, 62], 18);
  decal(bank, sheet, [0, 0, 15], 486, 211, [side < 0 ? 6 : 518, 543, 500, 217]);
  for (let j = 0; j < 4; j++)
    knob(bank, m, [(j - 1.5) * 116, -17, 16], 30, (j - 1.5) * 0.52, j === 0);
  const switches = frame(p, [side * 723, -826, 330], -1.47);
  box(switches, m.carbon, [0, 0, -13], [506, 146, 56], 14);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 51;
    box(switches, m.rubber, [x, 0, 17], [43, 79, 12], 5);
    box(switches, i === 8 ? m.accent : m.fascia, [x, 0, 29], [33, 65, 16], 6).rotation.x =
      i < 3 ? -0.16 : 0.16;
    box(switches, i < 3 ? m.green : m.liner, [x, 49, 16], [26, 6, 5]);
  }
}

function radio(p: THREE.Group, m: Finishes, sheet: Panel, side: number) {
  const base = frame(p, [-side * 789, -836, 237], -Math.PI / 2);
  box(base, m.carbon, [0, 0, -5], [404, 370, 49], 18);
  box(base, m.fascia, [0, 0, 18], [385, 350, 18], 9);
  const phone = frame(base, [-side * 102, 0, 27], 0, 0, -side * 0.09);
  box(phone, m.rubber, [0, 0, 3], [123, 334, 28], 13);
  for (const s of [-1, 1]) {
    box(phone, m.carbon, [0, s * 123, 24], [139, 105, 39], 14);
    box(phone, m.liner, [0, s * 116, 51], [108, 91, 63], 22);
    box(phone, m.fascia, [0, s * 118, 80], [101, 86, 25], 12);
    box(phone, m.accent, [0, s * 91, 91], [82, 7, 5], 2);
    rail(phone, m.carbon, [0, s * 117, 64], [0, s * 73, 93], 58, 38, 13);
  }
  box(phone, m.liner, [0, 0, 92], [57, 179, 39], 16);
  box(phone, m.carbon, [0, 0, 109], [43, 139, 12], 6);
  box(phone, m.accent, [side * 29, 12, 94], [9, 57, 15], 4);
  const controls = frame(base, [side * 73, 0, 27]);
  box(controls, m.carbon, [0, 0, 0], [176, 317, 15], 7);
  knob(controls, m, [0, 103, 8], 31, -0.45, true);
  for (let k = 0; k < 4; k++) {
    for (let j = -1; j <= 1; j++) {
      const x = j * 48,
        y = 29 - k * 44;
      box(controls, m.rubber, [x, y, 10], [42, 37, 10], 4);
      box(controls, k === 3 && j === 1 ? m.accent : m.fascia, [x, y, 17], [36, 31, 12], 4);
      const col = k < 3 ? 2 + j + 3 * k : j === 0 ? 10 : j < 0 ? 16 : 17;
      const row = k === 3 && j !== 0 ? (j < 0 ? 0 : 3) : 1;
      decal(controls, sheet, [x, y, 24], 27, 20, [col * 56 + 2, 774 + row * 41, 52, 38]);
    }
  }
  box(controls, m.green, [0, -132, 9], [62, 5, 3]);
  const points = [
    new THREE.Vector3(-side * 103, -121, 64),
    new THREE.Vector3(-side * 30, -145, 64),
  ];
  for (let i = 0; i <= 96; i++) {
    const angle = (i * Math.PI) / 6;
    points.push(
      new THREE.Vector3(
        side * (-8 + 12 * Math.sin(angle)),
        -137 + i * 2,
        58 + 12 * Math.cos(angle),
      ),
    );
  }
  points.push(new THREE.Vector3(0, 84, 52), new THREE.Vector3(0, 102, 24));
  const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 145, 3.8, 6);
  base.add(new THREE.Mesh(cord, m.rubber));
}

export function stations(
  ctx: ShipContext,
  body: THREE.Group,
  m: Finishes,
  panel: THREE.MeshStandardMaterial,
) {
  const sheet = paint(ctx);
  const displays = stationDisplays(ctx);
  for (const side of [-1, 1]) {
    const p = frame(body, [side * desk.x, 0, desk.z], 0, side * desk.yaw);
    structure(p, m, ctx.id);
    const ring = ctx.id === 'corona',
      tower = ctx.id === 'nadir';
    const x = -side * (ring ? 79 : tower ? 255 : 194);
    const w = ring ? 963 : tower ? 770 : 875;
    const main = frame(
      p,
      [x, ring ? -447 : tower ? -473 : -425, ring ? -316 : -257],
      ring ? -0.235 : -0.14,
      ring ? -side * 0.09 : 0,
    );
    box(main, m.liner, [0, -151, -153], [w - 51, 487, 128], 29);
    monitor(main, m, displays.panel, w, w * 0.548, [side < 0 ? 1 : 481, 1, 478, 262]);
    const u = side * (ring ? 735 : tower ? 582 : 614);
    const auxW = ring ? 442 : tower ? 656 : 518;
    const aux = frame(
      p,
      [u, ring ? -526 : tower ? -401 : -524, ring ? -107 : -206],
      ring ? -0.36 : -0.15,
      -side * (ring ? 0.49 : 0.34),
    );
    box(p, m.carbon, [u, -619, -430], [auxW - 16, 461, 245], 32);
    monitor(aux, m, displays.panel, auxW, auxW * 0.782, [side < 0 ? 1 : 481, 265, 478, 374]);
    const strip = frame(p, [x, -785, -44], -0.89);
    box(strip, m.fascia, [0, 0, -43], [879, 185, 104], 18);
    box(strip, m.rubber, [0, 0, 9], [850, 138, 17], 8);
    decal(strip, panel, [0, 0, 18], 821, 121, [449, 353, 638, 94]);
    for (const s of [-1, 0, 1]) box(strip, m.carbon, [s * 205.25, 0, 18], [4, 129, 7]);
    instrumentPod(p, m, ctx.id, side, sheet, displays.panel);
    keyboard(p, m, sheet);
    avionics(p, m, sheet, side);
    radio(p, m, sheet, side);
    if (side === comms[ctx.id].side) headset(p, m, ctx.id);
  }
  return (
    pose: VehiclePose,
    altitudeM: number,
    yawRad: number,
    origin: THREE.Vector3,
    daylight: number,
  ) => {
    sheet.emissiveIntensity = 0.17 + 0.53 * daylight;
    displays.update(pose, altitudeM, yawRad, origin);
  };
}
