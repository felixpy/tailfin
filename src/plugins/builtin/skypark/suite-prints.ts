import { hydrography } from './suite-charts';
import { shipNames } from '@/plugins/sdk/orbital-names';
import type { Suite } from './suite-plan';

type Page = CanvasRenderingContext2D;
const gold = '#eabe74';
const paper = '#f4e6bf';
const full = 2 * Math.PI;

function circle(c: Page, x: number, y: number, r: number, ink: string, outline = false) {
  c.beginPath();
  c.arc(x, y, r, 0, full);
  if (outline) {
    c.strokeStyle = ink;
    c.stroke();
  } else {
    c.fillStyle = ink;
    c.fill();
  }
}
function label(c: Page, t: string, x: number, y: number, px: number, ink = paper) {
  c.fillStyle = ink;
  c.font = '600 ' + px + 'px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(t, x, y);
}

function orrery(c: Page) {
  c.fillStyle = '#122735';
  c.fillRect(0, 0, 1536, 640);
  for (let i = 0; i < 800; i++) {
    const x = (i * 271.119) % 1536,
      y = (i * (i + 0.27) * 9.67) % 640;
    circle(c, x, y, i % 19 === 0 ? 2.4 : 0.94, i % 6 === 0 ? gold : paper);
  }
  c.save();
  c.translate(770, 322);
  c.rotate(-0.184);
  c.lineWidth = 1.7;
  for (let i = 0; i < 6; i++) {
    const a = 215 + i * 105,
      b = 110 + i * 34;
    c.beginPath();
    c.ellipse(0, 0, a, b, 0, 0, full);
    c.strokeStyle = i % 2 === 1 ? '#a57a49' : '#6b908b';
    c.stroke();
    c.save();
    const at = [2.97, 5.4, 3.938, 0.841, 2.209, 6.215][i]!;
    c.translate(Math.cos(at) * a, Math.sin(at) * b);
    const r = [18, 24, 22, 61, 26, 28][i]!;
    circle(c, 0, 0, r, [paper, '#5bacb7', '#dc683e', '#d1a263', paper, '#619ea7'][i]!);
    c.save();
    c.clip();
    circle(c, at > 2 ? -r * 0.66 : r * 0.66, 0, r, '#163949');
    c.restore();
    if (i === 3) {
      c.beginPath();
      c.ellipse(0, 0, 95, 19, -0.28, 0, Math.PI);
      c.lineWidth = 6;
      c.strokeStyle = gold;
      c.stroke();
    }
    c.restore();
  }
  circle(c, 0, 0, 78, gold);
  circle(c, 0, 0, 84, gold, true);
  for (let i = 0; i < 80; i++) {
    c.rotate(full / 80);
    c.fillStyle = gold;
    c.fillRect(91, -0.9, i % 5 === 0 ? 29 : 14, 1.8);
  }
  c.restore();
}

function hillside(c: Page, summer: boolean) {
  const strip = summer
    ? ['#ebba73', '#b46437', '#759981', '#355e51', '#173b31']
    : ['#f2d084', '#b07a53', '#45767d', '#225058', '#122f36'];
  c.fillStyle = summer ? '#eccc87' : '#edd4a1';
  c.fillRect(0, 0, 1536, 640);
  circle(c, summer ? 401 : 959, 244, 145, summer ? '#d95f31' : '#c45335');
  c.lineWidth = 2;
  for (let i = 0; i < 4; i++) circle(c, summer ? 401 : 959, 244, 166 + i * 13, '#b08143', true);
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(-6, 641);
    for (let x = -6; x <= 1542; x += 6) {
      const t = x * 0.005 + 5.23 * i;
      const d =
        Math.sin(t) * 112 +
        Math.cos(t * 1.983) * 32 +
        Math.sin(t * 4.37) * 20 +
        Math.cos(t * 13.62) * 4;
      c.lineTo(x, 246 + 75 * i + d * (summer ? 0.72 : 1));
    }
    c.lineTo(1542, 641);
    c.closePath();
    c.fillStyle = strip[i]!;
    c.fill();
    c.strokeStyle = '#eac177';
    c.stroke();
  }
  if (summer) {
    for (let j = 0; j < 6; j++) {
      c.save();
      c.translate(j % 2 ? 1560 : -50, 675);
      if (j % 2) c.scale(-1, 1);
      c.rotate(-0.43 + j * 0.172);
      c.fillStyle = j < 2 ? '#224941' : '#14302c';
      c.strokeStyle = '#bc9a5e';
      for (let h = 0; h < 12; h++) {
        const y = -h * 44,
          x = 62 + h * h * 1.46;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 26, y - 81, x + 169 - h * 4, y - 39);
        c.quadraticCurveTo(x + 115, y - 3, x, y);
        c.fill();
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 49, y - 48, x + 123, y - 39);
        c.stroke();
        c.fillRect(x - 5, y - 4, 7 + h * 3, 9);
      }
      c.beginPath();
      c.moveTo(62, 0);
      c.quadraticCurveTo(62, -256, 254, -508);
      c.lineWidth = 6;
      c.stroke();
      c.restore();
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const x = 380 + 35 * i,
        y = 172 + Math.sin(i * 1.73) * 44 + i * 3;
      c.lineWidth = 4;
      c.strokeStyle = '#1b3334';
      c.beginPath();
      c.moveTo(x - 14, y - 7);
      c.lineTo(x, y);
      c.lineTo(x + 11, y - 5);
      c.stroke();
    }
  }
}

function plate(c: Page, s: Suite) {
  const name = shipNames[s.id];
  c.fillStyle = '#112224';
  c.fillRect(0, 0, 550, 280);
  c.strokeStyle = gold;
  c.lineWidth = 4;
  c.strokeRect(12, 12, 526, 256);
  label(c, name.name.en.toUpperCase(), 275, 80, 41, gold);
  label(c, s.room, 275, 201, 92);
  for (const x of [34, 516]) for (const y of [34, 246]) circle(c, x, y, 6, gold);
}

function specimen(c: Page, species: number) {
  const stem = '#61542e';
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = stem;
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(-18, 78);
  c.bezierCurveTo(-35, 9, 28, -16, 12, -107);
  c.stroke();
  const count = species === 2 ? 4 : species === 1 ? 7 : 11;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const x =
      -18 * (1 - t) ** 3 - 3 * 35 * (1 - t) ** 2 * t + 3 * 28 * (1 - t) * t * t + 12 * t ** 3;
    const y =
      78 * (1 - t) ** 3 + 3 * 9 * (1 - t) ** 2 * t - 3 * 16 * (1 - t) * t * t - 107 * t ** 3;
    c.save();
    c.translate(x, y);
    const side = i % 2 === 0 ? -1 : 1;
    c.rotate(side * (1.523 - 1.013 * t + Math.sin(i) * 0.203));
    c.scale(side * (1 - t * 0.18), 1 - t * 0.16);
    const width = [7, 18, 38][species]!,
      height = [64, 78, 85][species]!;
    const leaf = c.createLinearGradient(-width, 0, width, 0);
    leaf.addColorStop(0, i % 3 ? '#496048' : '#68764f');
    leaf.addColorStop(0.49, i % 3 ? '#718150' : '#92905c');
    leaf.addColorStop(0.51, i % 3 ? '#345644' : '#466046');
    leaf.addColorStop(1, '#6b7a49');
    c.beginPath();
    c.moveTo(0, -7);
    if (species === 2) {
      for (const [a, b] of [
        [-23, 0],
        [-31, -17],
        [-20, -26],
        [-39, -38],
        [-40, -60],
        [-13, -45],
        [0, -85],
        [11, -48],
        [40, -58],
        [35, -31],
        [19, -25],
        [34, -7],
        [25, 1],
        [0, -7],
      ] as const)
        c.lineTo(a, b);
    } else {
      c.bezierCurveTo(-width * 1.5, -height * 0.32, -width, -height * 0.73, 3, -height);
      c.bezierCurveTo(width * 0.94, -height * 0.77, width * 1.32, -height * 0.38, 0, -7);
    }
    c.fillStyle = leaf;
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = '#c0b779';
    c.lineWidth = 0.76;
    for (let v = 0; v < 8; v++) {
      const py = -9 - (v * (height - 21)) / 8;
      for (const d of [-1, 1]) {
        c.beginPath();
        c.moveTo(-1, py);
        c.quadraticCurveTo(d * width * 0.43, py - 3, d * width, py - 17);
        c.stroke();
      }
    }
    c.restore();
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-4, -height * 0.51, species === 2 ? 0 : 3, -height + 2);
    c.strokeStyle = '#baaa68';
    c.lineWidth = 1.33;
    c.stroke();
    if (species === 0 && i % 3 === 1) {
      for (const ox of [-7, 4]) {
        c.fillStyle = ox < 0 ? '#45512a' : '#42363c';
        c.beginPath();
        c.ellipse(ox, -12, 5, 8, 0.26, 0, full);
        c.fill();
        circle(c, ox + 1, -15, 1.7, '#a5956a');
      }
    }
    c.restore();
  }
  c.restore();
}

function fieldNotes(c: Page, s: Suite) {
  const library = s.id === 'sky-gate';
  const labels = library
    ? ['North Sound', 'Meridian', 'East Bank']
    : ['Olea europaea', 'Laurus nobilis', 'Ficus carica'];
  c.fillStyle = library ? '#183944' : '#e7d8b9';
  c.fillRect(0, 0, 900, 376);
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(162 + i * 288, 190);
    c.lineWidth = 1.4;
    c.strokeStyle = library ? '#b8ab85' : '#a49674';
    c.strokeRect(-134, -174, 268, 344);
    c.strokeRect(-130, -170, 260, 336);
    c.font = '12px Georgia, serif';
    c.fillStyle = library ? paper : '#765330';
    c.textAlign = 'center';
    c.fillText(['I', 'II', 'III'][i]!, 0, -141);
    if (library) {
      c.save();
      c.translate(0, -20);
      hydrography(c, i);
      c.restore();
    } else specimen(c, i);
    c.fillStyle = library ? paper : '#392e23';
    c.font = 'italic 22px Georgia, serif';
    c.fillText(labels[i]!, 0, 135);
    c.restore();
  }
}
export function ephemeris(c: Page, el: number, az: number) {
  c.fillStyle = '#0b1c26';
  c.fillRect(0, 0, 900, 376);
  c.lineWidth = 2;
  for (let i = 1; i <= 4; i++) circle(c, 193, 188, 37 * i, '#3e747f', true);
  for (let i = 0; i < 72; i++) {
    const a = (i * full) / 72;
    circle(c, 193 + Math.sin(a) * 152, 188 - Math.cos(a) * 152, i % 9 ? 1.48 : 3, gold);
  }
  const angle = (az * full) / 360,
    r = 146 * (1 - Math.abs(el) / 90);
  const x = 193 + r * Math.sin(angle),
    y = 188 - r * Math.cos(angle);
  c.beginPath();
  c.moveTo(193, 188);
  c.lineTo(x, y);
  c.strokeStyle = gold;
  c.stroke();
  circle(c, x, y, 12, gold);
  circle(c, x, y, 17, gold, true);
  for (const [text, px, py] of [
    ['N', 193, 24],
    ['E', 362, 194],
    ['S', 193, 365],
    ['W', 23, 194],
  ] as const)
    label(c, text, px, py, 17);
  label(c, 'SOLAR   /   V-024', 638, 78, 29, gold);
  c.fillStyle = '#497785';
  c.fillRect(437, 101, 399, 2);
  label(c, 'AZ', 480, 188, 29, '#80c8cf');
  label(c, 'EL', 480, 272, 29, '#80c8cf');
  label(c, Math.round((az + 360) % 360) + '°', 672, 195, 66);
  label(c, Math.round(el) + '°', 672, 280, 66);
}

export function printRoom(c: Page, s: Suite, el: number, az: number) {
  c.save();
  c.beginPath();
  c.rect(0, 0, 1536, 640);
  c.clip();
  if (s.id === 'nadir') orrery(c);
  else hillside(c, s.id === 'corona');
  c.restore();
  c.save();
  c.translate(0, 646);
  if (s.id === 'nadir') ephemeris(c, el, az);
  else fieldNotes(c, s);
  c.translate(944, 0);
  plate(c, s);
  c.restore();
}

export function printPhoto(c: Page, photo: ImageBitmap) {
  const w = 1452,
    h = 556;
  const scale = Math.max(w / photo.width, h / photo.height);
  c.save();
  c.fillStyle = '#e2d8bb';
  c.fillRect(0, 0, 1536, 640);
  c.beginPath();
  c.rect(42, 42, w, h);
  c.clip();
  c.globalAlpha = 0.94;
  c.filter = 'saturate(76%) sepia(18%) contrast(96%)';
  c.drawImage(
    photo,
    768 - photo.width * 0.5 * scale,
    320 - photo.height * 0.5 * scale,
    photo.width * scale,
    photo.height * scale,
  );
  c.restore();
  c.save();
  c.strokeStyle = '#675444';
  c.lineWidth = 1.4;
  c.strokeRect(41, 41, w + 2, h + 2);
  c.lineWidth = 0.8;
  c.strokeRect(34, 34, w + 16, h + 16);
  c.restore();
}
