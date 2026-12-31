import { shipNames } from '@/plugins/sdk/orbital-names';
import * as THREE from 'three/webgpu';
import { pressureScale } from './room-markings';
import { artwork, prng, half, type Kit, type Point } from './furniture-kit';

type Ctx = CanvasRenderingContext2D;
const paper = '#e7d9b4',
  dark = '#161d26',
  rust = '#de512a';
function letter(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  col: string,
  mono = false,
) {
  c.fillStyle = col;
  c.font = 'bold ' + size + 'px ' + (mono ? 'Menlo,monospace' : 'Helvetica,Arial,sans-serif');
  c.fillText(text, x, y);
}
function disc(c: Ctx, x: number, y: number, r: number, col: string) {
  c.beginPath();
  c.fillStyle = col;
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fill();
}
function barcode(c: Ctx, x: number, y: number, w: number, h: number) {
  c.fillStyle = dark;
  const rnd = prng(98);
  for (let i = 0; i < w; i += 3 + rnd() * 6) c.fillRect(x + i, y, 1 + rnd() * 2, h);
}

function travel(c: Ctx) {
  c.fillStyle = paper;
  c.fillRect(0, 0, 512, 744);
  const grad = c.createLinearGradient(0, 10, 0, 720);
  grad.addColorStop(0, '#152331');
  grad.addColorStop(0.46, '#387480');
  grad.addColorStop(0.72, '#f5b876');
  grad.addColorStop(1, '#212428');
  c.fillStyle = grad;
  c.fillRect(15, 15, 482, 710);
  c.save();
  c.beginPath();
  c.rect(15, 15, 482, 710);
  c.clip();
  const rnd = prng(600);
  for (let i = 0; i < 110; i++) disc(c, rnd() * 512, rnd() * 312, rnd() * 1.4, paper);
  disc(c, 320, 334, 143, '#fd8463');
  c.strokeStyle = paper;
  c.lineWidth = 3.5;
  c.beginPath();
  c.ellipse(320, 334, 303, 74, -0.53, 0.18, 3.7);
  c.stroke();
  for (let i = 0; i < 5; i++) {
    c.fillStyle = ['#af6051', '#8a4943', '#4e3942', '#243343', '#142130'][i] ?? dark;
    c.beginPath();
    c.moveTo(0, 750);
    let rise = 0;
    for (let x = 0; x < 530; x += 3) {
      rise = rise * 0.92 + (rnd() - 0.5) * 19;
      const hz = 419 + i * 50 + Math.cos(x * 0.013 + i * 2) * 47 + rise;
      c.lineTo(x, hz);
    }
    c.lineTo(530, 750);
    c.fill();
  }
  letter(c, 'L U N A', 45, 130, 103, paper);
  letter(c, 'BY   NIGHT    /    RAIL    CO.', 53, 171, 22, paper, true);
  letter(c, 'NORTH LINE', 48, 677, 32, paper);
  letter(c, '001 · 12', 353, 677, 22, paper, true);
  c.restore();
}

const area = {
  travel: [0, 0, 410, 595],
  pressure: [416, 0, 96, 430],
  gauge: [752, 514, 210, 210],
  almanac: [416, 440, 96, 96],
  meter: [416, 544, 96, 52],
  coast: [0, 603, 126, 134],
  tower: [132, 603, 126, 134],
  log: [265, 603, 244, 134],
  bunk: [520, 0, 500, 118],
  danger: [520, 130, 500, 112],
  code: [520, 254, 500, 120],
  radio: [520, 388, 500, 105],
  card: [0, 752, 265, 136],
  tools: [520, 756, 248, 50],
  badge: [520, 508, 224, 224],
  tape: [284, 752, 184, 52],
  controls: [782, 748, 238, 74],
  dial: [789, 820, 144, 30],
  orbit: [276, 821, 79, 26],
  radioBook: [359, 821, 79, 26],
  thermal: [442, 821, 79, 26],
  optics: [525, 821, 79, 26],
  eva: [608, 821, 79, 26],
  nav: [691, 821, 79, 26],
  pass: [290, 864, 473, 152],
  radar: [939, 821, 79, 26],
  provisions: [971, 507, 50, 218],
  service: [772, 866, 239, 142],
  reserve: [3, 895, 192, 119],
  jaw36: [200, 898, 74, 35],
  jaw32: [200, 938, 74, 35],
  jaw27: [200, 978, 74, 35],
} as const;

function timetable(c: Ctx) {
  c.save();
  c.translate(area.pass[0], area.pass[1]);
  c.fillStyle = '#d8c8a1';
  c.fillRect(0, 0, 473, 152);
  c.fillStyle = '#183340';
  c.fillRect(10, 10, 453, 22);
  letter(c, 'SELENE    /    PASS WINDOWS', 56, 26, 12, paper, true);
  letter(c, 'C08    UTC', 342, 26, 12, paper, true);
  c.fillStyle = '#989472';
  for (let i = 0; i < 11; i++) c.fillRect(14 + i * 33, 40, 0.9, 90);
  for (let i = 0; i < 7; i++) c.fillRect(14, 40 + i * 15, 331, 0.9);
  for (let i = 0; i < 3; i++) {
    c.strokeStyle = ['#34504f', '#9c3f21', '#6e705b'][i]!;
    c.lineWidth = i === 1 ? 2.7 : 1.4;
    c.beginPath();
    for (let j = 0; j <= 330; j++) {
      const y = 85 - Math.sin(j * 0.029 + i * 0.53) * 38;
      c.lineTo(14 + j, y);
      if (i === 1 && j === 253) {
        c.fillStyle = '#9c3f21';
        c.fillRect(14 + j - 4, y - 4, 8, 8);
        letter(c, 'TYO', 20 + j, y - 3, 11, dark, true);
      }
    }
    c.stroke();
  }
  for (const [i, text] of ['01   04:36', '02   06:11', '03   07:46', '04   09:21'].entries())
    letter(c, text, 362, 61 + i * 21, 14, i === 2 ? '#9c3f21' : dark, true);
  c.save();
  c.strokeStyle = '#303d62';
  c.globalAlpha = 0.87;
  c.lineWidth = 2.9;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(391, 109);
  c.bezierCurveTo(363, 108, 377, 86, 418, 87);
  c.bezierCurveTo(473, 83, 467, 109, 419, 111);
  c.quadraticCurveTo(382, 114, 381, 103);
  c.stroke();
  c.restore();
  c.fillStyle = '#fff6cc55';
  c.fillRect(232, 0, 3, 152);
  c.fillStyle = '#32291332';
  c.fillRect(235, 0, 2, 152);
  c.restore();
  c.fillStyle = '#bbb99e';
  c.fillRect(...area.service);
  letter(c, 'SKYBAND', 787, 906, 29, dark);
  letter(c, 'VHF / RX-08', 788, 930, 18, dark, true);
  barcode(c, 790, 945, 198, 39);
}

function legends(c: Ctx) {
  c.save();
  for (const region of [area.controls, area.dial]) {
    const [x, y, w, h] = region;
    c.clearRect(x, y, w, h);
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, label] of ['PWR', 'A/B', 'RIT', 'REV', 'ANT', 'TUN', 'RST'].entries()) {
    letter(c, label, 801 + 33.33 * i, 810, 12, paper, true);
  }
  letter(c, 'S1   3   5   7   9   +20  +40', 901, 759, 11, paper, true);
  letter(c, 'MAIN TUNING', 861, 835, 16, paper, true);
  c.restore();
}

function snapshot(c: Ctx, city: boolean) {
  const rnd = prng(city ? 713 : 9812);
  c.save();
  c.translate(city ? 132 : 0, 603);
  c.fillStyle = paper;
  c.fillRect(0, 0, 126, 134);
  c.beginPath();
  c.rect(7, 7, 112, 105);
  c.clip();
  const sky = c.createLinearGradient(0, 0, 0, 103);
  sky.addColorStop(0, city ? '#293f60' : '#0d4564');
  sky.addColorStop(0.6, city ? '#b27274' : '#e9bb91');
  sky.addColorStop(1, city ? '#ffac75' : '#447689');
  c.fillStyle = sky;
  c.fillRect(0, 0, 126, 134);
  disc(c, 81, 58, 12, city ? '#f59772' : '#fff1b3');
  for (let i = 0; i < 160; i++) {
    c.fillStyle = city ? '#f8c88755' : '#fff3d77c';
    c.fillRect(81 + (rnd() - 0.5) * (3 + i * 0.22), 68 + i * 0.28, rnd() * 8, 0.6);
  }
  for (let row = 0; row < 3; row++) {
    const pitch = city ? 9 : 1;
    for (let x = 0; x < 126; x += pitch) {
      const y = city
        ? 57 + row * 18 - rnd() * 25
        : 79 + row * 14 + Math.sin(x * 0.06 + row * 3) * 10 + rnd() * 3;
      c.fillStyle = ['#665969', '#343849', '#181e31'][row] ?? dark;
      if (!city && row === 0 && x > 50) continue;
      c.fillRect(x, y, pitch + 1, 120 - y);
      if (city)
        for (let j = 0; j < 12; j++) {
          if (rnd() > 0.71) {
            c.fillStyle = '#ffbf7a';
            c.fillRect(x + 2 + (j % 2) * 4, y + 4 * Math.floor(j / 2) + 3, 2, 1);
          }
        }
    }
  }
  if (city) {
    c.fillStyle = dark;
    c.fillRect(37, 19, 2, 47);
    c.fillRect(34, 33, 8, 5);
    c.fillRect(32, 47, 12, 5);
    c.beginPath();
    c.moveTo(38, 28);
    c.lineTo(25, 87);
    c.lineTo(51, 87);
    c.fill();
    disc(c, 38, 19, 1.7, '#f87856');
  }
  c.restore();
}

function almanac(c: Ctx) {
  const gold = '#bfab78';
  c.save();
  c.translate(area.almanac[0], area.almanac[1]);
  c.strokeStyle = gold;
  c.lineWidth = 1.28;
  c.beginPath();
  c.arc(48, 37, 27, 0, 2 * Math.PI);
  c.moveTo(48, 6);
  c.lineTo(48, 68);
  c.moveTo(17, 37);
  c.lineTo(79, 37);
  c.stroke();
  c.beginPath();
  c.ellipse(48, 37, 43, 12, -0.557, 0, 2 * Math.PI);
  c.stroke();
  disc(c, 12, 60, 3.6, gold);
  letter(c, 'EPHEMERIS', 12, 88, 13, gold, true);
  c.restore();
}

function instruments(c: Ctx) {
  almanac(c);
  c.save();
  c.translate(416, 430);
  c.rotate(-half);
  c.fillStyle = '#cc983a';
  c.fillRect(0, 0, 430, 96);
  letter(c, 'AIR RESERVE', 18, 70, 58, dark);
  c.restore();
  c.save();
  c.translate(area.gauge[0] + area.gauge[2] / 2, area.gauge[1] + area.gauge[3] / 2);
  c.scale(0.819, 0.819);
  pressureScale(c, 'bar', 25, 'RES');
  const lens = c.createRadialGradient(0, 0, 67, -3, 6, 128);
  lens.addColorStop(0, 'rgba(51,38,19,0)');
  lens.addColorStop(0.74, 'rgba(51,38,19,.052)');
  lens.addColorStop(1, 'rgba(51,38,19,.61)');
  c.beginPath();
  c.arc(0, 0, 125, 0, 2 * Math.PI);
  c.fillStyle = lens;
  c.fill();
  c.restore();
  c.fillStyle = '#b5bd93';
  c.fillRect(...area.meter);
  letter(c, 'O.L', 425, 586, 34, dark, true);
  letter(c, 'Ω', 492, 571, 15, dark);
  c.fillStyle = dark;
  c.fillRect(491, 580, 13, 6);
  c.fillRect(504, 582, 2, 2);
  c.fillStyle = '#b5bd93';
  c.fillRect(500, 581, 3, 4);
}

function watchNotes(c: Ctx) {
  c.save();
  c.strokeStyle = '#293961';
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(468, 655);
  c.lineTo(472, 659);
  c.quadraticCurveTo(479, 650, 487, 647);
  c.moveTo(466, 673);
  c.lineTo(471, 678);
  c.lineTo(484, 664);
  c.moveTo(463, 694);
  c.lineTo(478, 690);
  c.stroke();
  c.translate(420, 615);
  c.transform(1, -0.06, -0.18, 1, 0, 0);
  c.beginPath();
  c.ellipse(6, 8, 4.5, 8.1, 0.069, 0, 6.5);
  c.moveTo(14, 1);
  c.lineTo(25, 0);
  c.lineTo(17, 16);
  c.moveTo(17, 8);
  c.lineTo(23, 7);
  c.moveTo(31, 5);
  c.lineTo(31, 6);
  c.moveTo(30, 12);
  c.lineTo(30, 13);
  c.moveTo(41, 1);
  c.lineTo(36, 10);
  c.lineTo(48, 10);
  c.moveTo(45, 5);
  c.lineTo(44, 17);
  c.moveTo(61, 1);
  c.bezierCurveTo(54, 3, 49, 15, 56, 16);
  c.bezierCurveTo(64, 16, 65, 4, 54, 10);
  c.moveTo(6, 21);
  c.quadraticCurveTo(31, 18, 67, 20);
  c.stroke();
  c.restore();
}

function paint(c: Ctx) {
  c.save();
  c.scale(0.8, 0.8);
  travel(c);
  c.restore();
  instruments(c);
  snapshot(c, false);
  snapshot(c, true);
  c.fillStyle = paper;
  c.fillRect(...area.log);
  letter(c, 'WATCH LOG', 276, 630, 20, dark, true);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = '#788692';
    c.fillRect(277, 645 + i * 18, 215, 1);
    c.fillRect(319, 643 + i * 18, 1, 18);
    c.fillRect(412, 643 + i * 18, 1, 18);
  }
  letter(c, '01   ACQUIRE    S-04', 279, 659, 13, dark, true);
  letter(c, '02   VERIFY     LOCK', 279, 676, 13, dark, true);
  letter(c, '03   TRANSFER   024', 279, 695, 13, dark, true);
  watchNotes(c);
  c.fillStyle = dark;
  c.fillRect(...area.bunk);
  letter(c, 'C  /  08', 543, 91, 93, paper);
  letter(c, 'CREW', 885, 50, 36, paper, true);
  letter(c, 'BERTH', 885, 88, 35, paper, true);
  c.fillStyle = '#e5aa3d';
  c.fillRect(...area.danger);
  c.fillStyle = dark;
  c.fillRect(535, 142, 110, 88);
  letter(c, '!', 574, 218, 85, paper);
  letter(c, 'CAUTION', 666, 189, 58, dark);
  letter(c, 'HIGH VOLTAGE', 669, 225, 27, dark, true);
  c.fillStyle = paper;
  c.fillRect(...area.code);
  letter(c, 'P/N  8047 A', 538, 300, 34, dark, true);
  letter(c, 'REV     02', 538, 348, 29, dark, true);
  barcode(c, 801, 272, 194, 80);
  c.fillStyle = '#282d31';
  c.fillRect(...area.radio);
  letter(c, 'RX', 542, 456, 36, '#b5dece', true);
  letter(c, '145.800', 614, 466, 72, '#c2f3db', true);
  letter(c, 'MHz', 938, 461, 31, '#c2f3db', true);
  timetable(c);
  c.fillStyle = paper;
  c.fillRect(...area.card);
  c.save();
  c.translate(area.card[0], area.card[1]);
  c.scale(area.card[2] / 444, area.card[3] / 228);
  c.translate(-520, -508);
  c.fillStyle = rust;
  c.fillRect(520, 508, 444, 52);
  letter(c, 'RETURN   /   PASSENGER', 541, 546, 26, paper, true);
  letter(c, 'TYO', 538, 639, 72, dark);
  letter(c, '> SEL', 724, 639, 67, dark, true);
  letter(c, 'GATE', 545, 677, 21, dark, true);
  letter(c, '10.4', 545, 710, 28, dark, true);
  barcode(c, 672, 663, 254, 50);
  c.restore();
  c.fillStyle = rust;
  c.fillRect(...area.tools);
  letter(c, 'FIELD KIT', 531, 793, 34, paper);
  c.fillRect(711, 763, 2, 36);
  letter(c, '06', 724, 792, 27, paper, true);
  c.save();
  c.translate(area.badge[0], area.badge[1]);
  c.scale(area.badge[2] / 265, area.badge[3] / 265);
  c.translate(0, -752);
  disc(c, 132, 885, 131, paper);
  disc(c, 132, 885, 118, '#1a3346');
  disc(c, 138, 869, 70, rust);
  c.save();
  c.strokeStyle = paper;
  c.lineWidth = 7;
  c.beginPath();
  c.ellipse(133, 879, 107, 24, -0.58, 0, Math.PI * 2);
  c.stroke();
  letter(c, shipNames.selene.code, 81, 974, 25, paper);
  c.restore();
  c.restore();
  c.fillStyle = '#bfa577';
  c.fillRect(...area.tape);
  const books = ['ORBIT', 'COMMS', 'ECLSS', 'OPTICS', 'EVA', 'NAV'];
  for (const [i, title] of books.entries()) {
    const x = 276 + 83 * i;
    c.fillStyle = paper;
    c.fillRect(x, 821, 79, 26);
    c.fillStyle = i === 2 ? rust : dark;
    c.fillRect(x, 821, 6, 26);
    letter(c, title, x + 12, 840, 16, dark, true);
  }
  c.fillStyle = paper;
  c.fillRect(...area.radar);
  c.fillRect(...area.provisions);
  letter(c, 'RADAR', 951, 840, 16, dark, true);
  c.save();
  c.translate(971, 725);
  c.rotate(-half);
  c.fillStyle = rust;
  c.fillRect(0, 0, 9, 50);
  letter(c, 'C08  PROVISIONS', 19, 22, 18, dark, true);
  barcode(c, 20, 27, 174, 15);
  c.restore();
  c.fillStyle = '#e3ddc4';
  c.fillRect(...area.reserve);
  c.fillStyle = dark;
  c.fillRect(3, 895, 192, 28);
  letter(c, 'AIR / UN 1002', 13, 916, 18, paper, true);
  letter(c, 'COMPRESSED AIR', 13, 942, 16, dark, true);
  letter(c, 'VOL    90 L', 13, 958, 13, dark, true);
  letter(c, 'WP     200 bar', 13, 973, 13, dark, true);
  barcode(c, 12, 979, 171, 26);
  for (const [i, name] of ['36', '32', '27'].entries()) {
    c.fillStyle = '#9d9e90';
    c.fillRect(200, 898 + 40 * i, 74, 35);
    letter(c, name, 220, 925 + 40 * i, 25, '#474d4c', true);
  }
  const rnd = prng(192);
  for (let i = 0; i < 32000; i++) {
    c.fillStyle = rnd() > 0.4 ? 'rgba(23,19,18,.17)' : 'rgba(252,240,218,.16)';
    const x = rnd() * 1024,
      y = rnd() * 1024;
    if (x > 406 && x < 967 && y > 500 && y < 739) continue;
    c.fillRect(x, y, 1 + rnd() * 3, 1 + rnd());
  }
  legends(c);
}

export function prints(k: Kit) {
  const t = artwork(k.bag, 1536, 1536, (c) => {
    c.scale(1.5, 1.5);
    paint(c);
  });
  const mat = k.bag.track(
    new THREE.MeshStandardMaterial({
      map: t,
      alphaTest: 0.4,
      metalness: 0.04,
      roughness: 0.76,
      emissiveMap: t,
      emissive: 0x777470,
    }),
  );
  return (name: keyof typeof area, at: Point, w: number, roll = 0, flat = false, radius = 0) => {
    const [x, y, a, b] = area[name];
    const p = new THREE.PlaneGeometry(w, (w * b) / a, radius ? 16 : 1);
    if (radius) {
      const pts = p.getAttribute('position');
      for (let i = 0; i < pts.count; i++) {
        const angle = pts.getX(i) / radius;
        pts.setX(i, Math.sin(angle) * radius);
        pts.setZ(i, (Math.cos(angle) - 1) * radius);
      }
      p.computeVertexNormals();
    }
    const uv = p.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        (x + 2 + (a - 4) * uv.getX(i)) / 1024,
        1 - (y + b - 2 - (b - 4) * uv.getY(i)) / 1024,
      );
    p.rotateZ(roll);
    if (flat) p.rotateX(-half);
    k.part(p.translate(...at), 0xffffff, mat);
  };
}

export type Mark = ReturnType<typeof prints>;
