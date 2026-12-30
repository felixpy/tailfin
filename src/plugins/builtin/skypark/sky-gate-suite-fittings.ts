import { CanvasTexture, Texture } from 'three/webgpu';
import type { ShipContext } from './spec';

export function galleryFittings({ bag }: ShipContext) {
  if (import.meta.env.SSR) return bag.track(new Texture());
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const map = bag.track(new CanvasTexture(canvas));
  map.name = 'Sky Gate · winter garden';
  map.flipY = false;
  const c = canvas.getContext('2d');
  if (!c) return map;
  type Fill = string | CanvasGradient;
  const panel = (x: number, y: number, w: number, h: number, color: Fill, r = 0) => {
    c.fillStyle = color;
    if (!r) return c.fillRect(x, y, w, h);
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const ramp = (x: number, y: number, w: number, h: number, ...colors: string[]) => {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    colors.forEach((color, k) => g.addColorStop(k / (colors.length - 1), color));
    return g;
  };
  const pool = (x: number, y: number, rx: number, ry: number, tint: string) => {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, tint);
    g.addColorStop(1, 'rgba(235,172,97,0)');
    panel(-1, -1, 2, 2, g);
    c.restore();
  };
  const brass = (x: number, y: number, w: number, h: number) =>
    panel(x, y, w, h, ramp(x, 0, w, 0, '#513727', '#f2d195', '#a97740', '#5e3a23'));
  const lamp = (x: number, y: number, r: number) => {
    pool(x, y, r * 2.84, r * 3.2, '#ffb65661');
    c.beginPath();
    c.ellipse(x, y, r, 1.17 * r, 0, 0, Math.PI * 2);
    c.fillStyle = ramp(x - r, 0, 2 * r, 0, '#daa96d', '#fffde1', '#ffebbf', '#d89a57');
    c.fill();
  };
  const limestone = ['#4d3425', '#c8ac88', '#ebd8aa', '#896d53', '#36231b'];
  const vessel = (x: number, floor: number, r: number, glaze: string[]) => {
    const clay = ramp(x - r, 0, r * 2, 0, ...glaze);
    panel(x - 1.3 * r, floor - 1.1, 2.6 * r, 2.6, '#2217139a', 1.3);
    panel(x - 0.47 * r, floor - 2.6 * r, 0.94 * r, r, clay);
    panel(x - r, floor - 1.9 * r, 2 * r, 1.9 * r, clay, 0.72 * r);
    panel(x - 0.5 * r, floor - 2.6 * r, r, 1.2, '#e5bc86');
  };
  const celadon = ['#172422', '#64817a', '#93b3a2', '#52635a', '#243535'];
  for (let i = 0; i < 3; i++) {
    const span = i === 0 ? 1024 : 512;
    c.save();
    c.translate(i === 2 ? 512 : 0, i === 0 ? 0 : 320);
    c.beginPath();
    c.rect(0, 0, span, 320);
    c.clip();
    panel(0, 0, span, 320, ramp(0, 0, 0, 320, '#351f19', '#805334', '#70442a', '#2c1a16'));
    for (let x = 1; x < span; x += 5) {
      panel(x, 0, 2, 320, '#271a157a');
      panel(x + 2, 0, 1, 320, '#ffc48039');
    }
    for (const x of i === 0 ? [28, 839] : [28]) {
      if (i !== 1) {
        panel(x, 28, 157, 285, ramp(x, 28, 157, 0, '#725648', '#c5aa7e', '#867667', '#726052'), 10);
        for (let k = 0; k < 7; k++) panel(x + 21 + k * 20, 28, 1, 280, '#301f1668');
        for (let j = 0; j < 4; j++) panel(x, 62 + j * 66, 157, 1, '#301f1668');
        panel(x + 64, 84, 28, 120, '#422a20', 12);
        brass(x + 72, 75, 12, 138);
        panel(x + 74, 93, 8, 95, '#ffefd7', 2);
        pool(x + 76, 136, 70, 134, '#ffcb6782');
        continue;
      }
      panel(x, 37, 157, 299, '#271c18', 48);
      panel(x + 5, 42, 147, 287, ramp(x, 0, 154, 0, ...limestone), 47);
      panel(x + 11, 49, 135, 286, '#201817', 43);
      panel(x + 19, 57, 119, 272, ramp(0, 62, 0, 246, '#a26f44', '#553d2a', '#382824'), 37);
      panel(x + 20, 171, 117, 145, '#201712');
      for (const j of [22, 80]) {
        panel(x + j, 173, 55, 141, ramp(x + j, 0, 55, 0, '#3e261a', '#775136', '#51311d'));
        brass(x + j + (j === 22 ? 49 : 4), 242, 2.4, 27);
      }
      panel(x + 20, 162, 117, 1.8, '#f4c081');
      pool(x + 77, 158, 62, 58, '#ffb66c65');
    }
    if (i === 0) {
      panel(208, 24, 608, 287, '#211a18', 86);
      panel(212, 28, 600, 279, ramp(0, 26, 0, 274, ...limestone), 82);
      c.save();
      c.beginPath();
      c.roundRect(218, 34, 588, 269, 75);
      c.clip();
      panel(218, 34, 588, 269, ramp(0, 34, 0, 268, '#23424a', '#759292', '#c69a71', '#514536'));
      pool(619, 110, 133, 124, '#ffd38b6c');

      for (let j = 0; j < 4; j++) {
        c.beginPath();
        c.moveTo(214, 312);
        for (let x = 214; x < 811; x += 2) {
          c.lineTo(
            x,
            157 +
              j * 31 +
              Math.sin(j * 4 + x * 0.014) * 31 +
              Math.sin(x * 0.042 + j) * 8 +
              Math.sin(x * 0.082 + j * 4) * 3,
          );
        }
        c.lineTo(814, 312);
        c.fillStyle = ['#657c79', '#445955', '#344948', '#203338'][j]!;
        c.fill();
        c.strokeStyle = '#e6c18a9e';
        c.lineWidth = 1.4;
        c.stroke();
      }
      for (let x = 225; x < 809; x += 43) {
        panel(x, 28, 1, 275, '#181f1b6c');
        panel(x + 1, 28, 1, 275, '#ffdda334');
      }
      c.restore();
    } else if (i === 1) {
      panel(220, 42, 584, 272, '#1f1b16', 24);
      const covers = ['#93492d', '#816e48', '#29403c', '#613929', '#2f373a', '#ae8a55'];
      for (let k = 0; k < 8; k++) {
        const y = 79 + k * 23;
        const niche = 231 + ((7 * k + 3) % 13) * 5;
        for (let u = 231; u < 383; u += 5) {
          if (u >= niche && u < niche + 30) continue;
          const h = 8 + Math.round(9 * Math.abs(Math.sin(u * 37 + k * 17)));
          panel(u, y - h, 4, h, covers[(u * 13 + k * 17) % 6]!);
          panel(u + 1, y - h + 3, 2, 1, '#f5d7938c');
        }
        if (k % 3 === 1) {
          vessel(niche + 15, y, 5.8, celadon);
        } else {
          for (let j = 0; j < 3; j++) {
            panel(niche + j * 1.8, y - 4 * (j + 1), 22, 3.6, covers[(k + j) % 6]!);
          }
        }
        panel(226, y, 158, 3, '#926b43');
        panel(229, y + 5, 154, 14, ramp(0, y + 5, 0, 14, '#eca96359', '#75493300'));
      }
      for (const x of [227, 322]) brass(x, 54, 5, 221);
      panel(383, 32, 258, 258, ramp(0, 32, 0, 258, '#433126', '#734428', '#321f17'), 18);
      for (let x = 390; x < 512; x += 6) panel(x, 38, 2, 241, '#311b1470');
      panel(433, 54, 158, 203, ramp(448, 78, 123, 188, '#193638', '#475452', '#203534'), 61);
      brass(446, 124, 3.2, 86);
      for (let j = 0; j < 23; j++) {
        c.beginPath();
        c.moveTo(457 + j * 2.5, 202);
        c.quadraticCurveTo(458 + j * 2.5, 164, 466 + j * 2.5, 92 + Math.sin(j * 0.147) * 22);
        c.strokeStyle = j % 5 ? '#ac8154' : '#e5c98e';
        c.lineWidth = 1.23;
        c.stroke();
      }
    } else {
      panel(203, 28, 618, 272, '#2e1c14', 19);
      panel(209, 34, 606, 260, ramp(0, 32, 0, 248, '#192a2b', '#40524c', '#26332f'), 14);
      for (let x = 218; x < 512; x += 6) {
        panel(x, 36, 2.5, 230, '#15262774');
        panel(x + 2, 36, 1, 230, '#b9a57243');
      }
      for (const x of [228, 305]) {
        panel(x, 58, 64, 186, '#172020', 32);
        panel(x + 3, 61, 58, 180, ramp(0, 62, 0, 178, ...limestone), 29);
        panel(x + 6, 64, 52, 174, ramp(0, 62, 0, 172, '#79563a', '#ebbe7e', '#8c5332'), 26);
        brass(x + 29, 101, 6, 102);
        lamp(x + 32, 144, 9);
      }
      c.save();
      c.translate(512, 149);
      panel(-89, -89, 178, 178, '#0f1f1c', 89);
      panel(-85, -85, 170, 170, ramp(0, -85, 0, 170, ...limestone), 85);
      panel(-80, -80, 160, 160, ramp(0, -80, 0, 160, '#172422', '#3d544f', '#221e19'), 80);
      for (let j = 0; j <= 36; j++) {
        brass(-1.2, 32, 2.4, j % 3 ? 38 : 48);
        c.rotate(Math.PI / 36);
      }
      panel(-39, -39, 78, 78, ramp(0, -39, 0, 78, ...limestone), 39);
      panel(-34, -34, 68, 68, ramp(0, -34, 0, 68, '#211e17', '#bb8b54', '#664429'), 34);
      c.restore();
    }
    for (const x of [84, 260, 512, 768, 934]) pool(x, 26, 95, 201, '#ffc77b88');
    panel(0, 0, 1024, 15, '#251917');
    panel(0, 15, 1024, 25, ramp(0, 15, 0, 25, '#ffe4a8ba', '#b27d3c00'));
    panel(0, 15, 1024, 2, '#ffe8b0');
    panel(0, 293, 1024, 27, ramp(0, 293, 0, 27, '#140e0800', '#140e08cc'));
    panel(201, 262, 622, 54, '#342015', 3);
    for (let k = 0; k < 15; k++) {
      const x = 203 + k * 41.3;
      panel(x, 265, 40, 43, ramp(x, 265, 37, 0, '#4f3022', '#88583c', '#684322'));
      brass(x + 18, 268, 5, 2.3);
    }
    panel(197, 259, 628, 5, '#d9caa2');
    panel(199, 264, 625, 14, ramp(0, 264, 0, 14, '#ffb76db2', '#af551f00'));
    if (i !== 1) {
      const x = i === 0 ? 741 : 389;
      vessel(x, 259, 11.7, celadon);
      vessel(x - 20, 259, 7.3, limestone);
    }
    c.restore();
  }
  for (let i = 0; i < 2; i++) {
    c.save();
    c.translate(512 * i, 640);
    if (i === 0) {
      for (const x of [170, 342]) panel(x, 0, 1.25, 123, '#b6996b');
      for (const [y, half] of [
        [98, 119],
        [125, 87],
        [149, 52],
      ] as const) {
        for (let x = 256 - half; x <= 256 + half; x += 5) {
          const h = 16 + Math.abs(Math.sin(x * 3.275)) * 16;
          panel(x, y, 3.5, h, ramp(x, y, 0, h, '#ab8356', '#fce2ac', '#a77b4d'));
        }
        panel(
          253 - half,
          y - 1,
          half * 2 + 6,
          4,
          ramp(256 - half, 0, 2 * half, 0, '#644028', '#bc9557', '#474335', '#7f5633'),
        );
        pool(256, y + 11, half * 1.13, 24, '#ffbb5257');
      }
    } else {
      for (let k = 0; k < 9; k++) {
        const x = 106 + k * 37;
        const y = 105 + Math.sin(k * 2.19) * 36 + k * 5;
        panel(x - 0.7, 0, 1.4, y, '#957454');
        brass(x - 2.2, y - 28, 4.4, 24);
        lamp(x, y, 6.34 + (k % 3) * 1.09);
        panel(x - 7, y, 14, 1.3, '#9d7343');
      }
    }
    c.save();
    c.beginPath();
    c.rect(3, 6, 82, 201);
    c.clip();
    if (!i) {
      panel(18, 199, 53, 8, '#453324', 4);
      brass(17, 199, 56, 4);
      brass(40, 57, 7, 143);
      brass(34, 72, 19, 24);
      panel(10, 24, 68, 47, ramp(10, 0, 68, 0, '#835431', '#ffdea0', '#f4da9d', '#b78e59'), 4);
      for (let k = 0; k < 17; k++) panel(11 + 4 * k, 28, 1, 39, '#55402b72');
      panel(10, 26, 68, 1.4, '#fff0c8');
      panel(10, 66, 68, 1.4, '#fff3ce');
      pool(44, 63, 40, 45, '#ffdc948a');
    } else {
      for (let k = 0; k < 160; k++) {
        const d = Math.cos(k * 2.399) * 32 * (0.4 + (0.6 * (k % 7)) / 6);
        const y = 24 + (k % 49) * 2.12 + d * d * 0.018;
        const x = 44 + d;
        c.strokeStyle = '#59422d';
        c.lineWidth = k % 2 ? 0.88 : 0.48;
        c.beginPath();
        c.moveTo(44, 162);
        c.quadraticCurveTo(44 + d * 0.26, y + 17, x, y);
        c.stroke();
        for (let j = 0; j < 12; j++) {
          const a = j * 2.39 + k * 7.15;
          c.beginPath();
          c.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 10, 5, 1.96, a, 0, Math.PI * 2);
          c.fillStyle = ['#324838', '#868636', '#506530', '#bdac57', '#405133', '#657331'][
            (j + k) % 6
          ]!;
          c.fill();
        }
      }
      panel(
        18,
        146,
        52,
        61,
        ramp(18, 0, 52, 0, '#211c18', '#925f40', '#bd8c5d', '#62402a', '#2c201c'),
        7,
      );
      brass(17, 147, 54, 2);
      brass(20, 198, 48, 3);
    }
    c.restore();
    c.translate(0, 208);
    const start = i === 0 ? 79 : 118;
    const width = 512 - start * 2;
    panel(start, 115, width, 63, '#291c14', 4);
    panel(
      start,
      116,
      width,
      49,
      ramp(start, 0, width, 0, ...(i === 0 ? limestone : ['#142625', '#38534b', '#21332e'])),
      6,
    );
    for (let x = start + 4; x < 512 - start - 2; x += 4) panel(x, 118, 1.8, 44, '#130d0a56');
    panel(start - 3, 114, width + 6, 5, '#f2d5a2', 2);
    panel(start, 118, width, 19, ramp(0, 118, 0, 19, '#ffc36095', '#ffc36000'));
    panel(start + 4, 165, width - 8, 1.8, '#d69e55');
    for (const x of [start + 43, 512 - start - 43]) {
      panel(x - 9, 111, 18, 3, '#cdb182');
      brass(x - 2, 82, 4, 30);
      lamp(x, 84, 7.4);
      pool(x, 111, 45, 6, '#ffdb9177');
    }
    for (const x of [206, 259, 320]) panel(x, 107, 26, 7, '#513729', 2);
    c.restore();
  }
  return map;
}
