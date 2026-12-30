import * as T from 'three/webgpu';
import type { DisposableBag } from '../index';
import type { Pt } from './joinery';
import { compass } from './gallery-craft';
import { station, seats } from './plan';
import { shipNames } from '../orbital-names';

export function signShop(bag: DisposableBag, root: T.Group) {
  function face(
    at: Pt,
    w: number,
    h: number,
    yaw: number,
    paint: (c: CanvasRenderingContext2D, w: number, h: number) => void,
    glow = 1,
    flat = false,
  ) {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1536, Math.max(512, Math.round(w * 391)));
    canvas.height = Math.max(96, Math.round((canvas.width * h) / w));
    const c = canvas.getContext('2d');
    if (!c) return;
    paint(c, canvas.width, canvas.height);
    const map = bag.track(new T.CanvasTexture(canvas));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    const material = bag.track(
      new T.MeshBasicMaterial({
        color: new T.Color().setScalar(glow),
        map,
        transparent: true,
        depthWrite: false,
      }),
    );
    const plate = new T.Mesh(bag.track(new T.PlaneGeometry(w, h)), material);
    plate.position.set(...at);
    plate.rotation.set(flat ? -Math.PI / 2 : 0, yaw, 0, 'YXZ');
    plate.renderOrder = 1;
    root.add(plate);
    return plate;
  }
  function sign(
    at: Pt,
    width: number,
    height: number,
    yaw: number,
    title: string,
    sub: string,
    color = '#ffce90',
  ) {
    return face(
      at,
      width,
      height,
      yaw,
      (c, w, h) => {
        const plate = c.createLinearGradient(0, 0, 0, h);
        plate.addColorStop(0, '#0b1519');
        plate.addColorStop(0.24, '#1e3035');
        plate.addColorStop(1, '#101b1e');
        c.fillStyle = plate;
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#a79365';
        c.lineWidth = Math.max(1, h * 0.008);
        c.strokeRect(h * 0.048, h * 0.048, w - 0.096 * h, h - 0.096 * h);
        c.textAlign = 'center';
        c.font = '500 ' + h * 0.385 + 'px Georgia,serif';
        c.fillStyle = '#ffefd2';
        c.fillText(title, w * 0.5, h * 0.493, w - 0.36 * h);
        c.fillStyle = color;
        c.font = '500 ' + h * 0.166 + 'px Menlo,monospace';
        c.fillText(sub, w * 0.5, h * 0.794, w - h * 0.37);
      },
      1.225,
    );
  }
  function number(
    at: Pt,
    width: number,
    height: number,
    yaw: number,
    title: string,
    color = '#fcf3d9',
    flat = false,
  ) {
    return face(
      at,
      width,
      height,
      yaw,
      (c, w, h) => {
        c.textAlign = 'center';
        c.fillStyle = color;
        c.font = '900 ' + h * 0.99 + 'px Helvetica Neue, Arial, sans-serif';
        c.fillText(title, w / 2, h * 0.854, w * 0.994);
      },
      1.38,
      flat,
    );
  }
  return { face, sign, number };
}

function routeCard(c: CanvasRenderingContext2D, width: number, height: number) {
  c.scale(width / 512, height / 377);
  c.fillStyle = '#182d28';
  c.font = '26px Georgia,serif';
  c.fillText('Transfer gallery', 32, 47);
  c.strokeStyle = '#8d642f';
  c.lineWidth = 1;
  c.strokeRect(19, 15, 474, 347);
  c.beginPath();
  c.moveTo(32, 59);
  c.lineTo(480, 59);
  c.stroke();
  const x = (v: number) => 256 - v * 18;
  const z = (v: number) => 396 - v * 18;
  const a = x(station.liftX);
  const b = z(station.gallery);
  const h = z(station.hall);
  const l = z(station.liftEnd);
  c.beginPath();
  c.moveTo(x(9.78), b);
  c.lineTo(a - 31, b);
  c.lineTo(a - 31, l);
  c.lineTo(a + 31, l);
  c.lineTo(a + 31, b);
  c.lineTo(x(-9.78), b);
  c.lineTo(x(-9.78), h);
  c.lineTo(x(-1.72), h);
  c.lineTo(x(-1.72), z(station.hatch));
  c.lineTo(x(1.72), z(station.hatch));
  c.lineTo(x(1.72), h);
  c.lineTo(x(9.78), h);
  c.closePath();
  c.fillStyle = 'rgba(80,119,97,.19)';
  c.fill();
  c.strokeStyle = '#274039';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#274039';
  for (const chair of seats)
    c.fillRect(x(chair.x) - chair.w * 9, z(chair.z) - chair.d * 9, chair.w * 18, chair.d * 18);
  c.fillRect(215, 166, 82, 12);
  c.font = '600 16px "Helvetica Neue",sans-serif';
  c.fillText('Deck lift', a + 42, l + 25);
  c.fillText('Private suite', x(-1.72) + 10, z(4.21));
  c.strokeStyle = '#a0442b';
  c.fillStyle = '#a0442b';
  c.lineWidth = 4;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(256, z(4.04));
  c.lineTo(256, z(8.98));
  c.lineTo(a, z(8.98));
  c.lineTo(a, l + 23);
  c.stroke();
  for (const [px, py] of [
    [256, z(4.04)],
    [a, l + 23],
  ] as const) {
    c.beginPath();
    c.arc(px, py, 6, 0, 2 * Math.PI);
    c.fill();
  }
}

export function starChart(bag: DisposableBag, root: T.Group, z: number, id: string) {
  const ship = shipNames[id as keyof typeof shipNames] ?? shipNames.corona;
  const width = 3.94,
    height = 1.56;
  const { face } = signShop(bag, root);
  face([0.459, 1.0102, 12.361], 0.307, 0.226, Math.PI - 0.166, routeCard, 0.81, true);
  return face(
    [0, 1.96, z],
    width,
    height,
    Math.PI,
    (c, w, h) => {
      const tone = id === 'nadir' || id === 'selene' ? '#203646' : '#1c3e3b';
      const surface = c.createLinearGradient(0, 0, 0, h);
      surface.addColorStop(0, '#101615');
      surface.addColorStop(0.18, tone);
      surface.addColorStop(0.81, '#121f22');
      surface.addColorStop(1, '#0a1315');
      c.fillStyle = surface;
      c.fillRect(0, 0, w, h);
      const brass = c.createLinearGradient(0, 0, w, h * 0.41);
      for (const [pos, color] of [
        [0, '#a88955'],
        [0.26, '#f3d9ab'],
        [0.49, '#a98752'],
        [0.67, '#f6dfbd'],
        [0.93, '#b29062'],
        [1, '#dac293'],
      ] as const)
        brass.addColorStop(pos, color);
      const engraved = (x: number, y: number, a: number, b: number) => {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(a, b);
        c.stroke();
      };
      c.save();
      c.translate(w * (0.5 - compass.x / width), h * (0.5 - (compass.y - 1.96) / height));
      const radius = (w * compass.r) / width;
      c.scale(radius, radius);
      const arc = (r: number) => {
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
      };
      c.lineWidth = 0.0035;
      c.strokeStyle = '#adb7924d';
      for (let i = 1; i < 15; i++) arc(i * 0.061);
      for (let i = 0; i < 48; i++) {
        c.rotate(Math.PI / 24);
        engraved(0.167, 0, 0.872, 0);
      }
      c.lineWidth = 0.006;
      c.strokeStyle = '#c2aa7b';
      for (const r of [0.187, 0.608, 0.821, 0.985]) arc(r);
      c.font = '500 14px Georgia, serif';
      c.textAlign = 'center';
      c.fillStyle = '#eacb94';
      for (let i = 0; i < 180; i++) {
        c.lineWidth = i % 5 === 0 ? 0.007 : 0.0037;
        engraved(0, -0.973, 0, i % 5 === 0 ? -0.901 : -0.943);
        if (i % 15 === 0) {
          c.save();
          c.scale(1 / radius, 1 / radius);
          c.fillText(String(i * 2), 0, -0.752 * radius);
          c.restore();
        }
        c.rotate(Math.PI / 90);
      }
      c.strokeStyle = '#dcbd7f';
      c.lineWidth = 0.006;
      for (let i = 0; i < 16; i++) {
        const r = i % 4 === 0 ? 0.705 : i % 2 === 0 ? 0.542 : 0.369;
        c.fillStyle = '#e5c287';
        c.beginPath();
        c.moveTo(0, -r);
        c.lineTo(0, -0.136);
        c.lineTo(0.066, -0.164);
        c.fill();
        c.beginPath();
        c.moveTo(0, -r);
        c.lineTo(-0.066, -0.164);
        c.lineTo(0, -0.136);
        c.stroke();
        c.rotate(Math.PI / 8);
      }
      c.restore();
      const left = 0.071 * w;
      c.lineWidth = 1.4;
      c.strokeStyle = brass;
      c.strokeRect(h * 0.035, h * 0.035, w - h * 0.07, h - h * 0.07);
      c.strokeStyle = '#c6a46a82';
      c.strokeRect(h * 0.046, h * 0.046, w - h * 0.092, h - h * 0.092);
      c.font = '500 ' + h * 0.044 + 'px Menlo, monospace';
      c.fillStyle = '#eed5a4';
      c.fillText(ship.code + '    /    RESIDENCE', left, h * 0.274);
      c.font = '500 ' + h * 0.146 + 'px Georgia, serif';
      c.fillStyle = brass;
      c.fillText(ship.name.en.toUpperCase(), left - 0.003 * w, h * 0.478, 0.448 * w);
      c.lineWidth = h * 0.0028;
      c.strokeStyle = brass;
      engraved(left, h * 0.547, w * 0.481, h * 0.547);
      c.lineWidth = 0.008 * h;
      c.strokeStyle = '#c0e4dc';
      const mark = h * 0.718;
      engraved(left, mark, left + 0.123 * h, mark);
      for (const s of [-1, 1]) engraved(left, mark, left + 0.036 * h, mark + s * 0.034 * h);
      c.fillStyle = '#c0e4dc';
      c.font = '600 ' + h * 0.057 + 'px Helvetica Neue, Arial, sans-serif';
      c.fillText('DECK LIFT', left + 0.162 * h, mark + 0.021 * h);
      const noise = c.getImageData(0, 0, w, h);
      let seed = 9321;
      for (let i = 0; i < noise.data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const density = ((seed >>> 19) / 8192 - 0.5) * 13;
        for (let j = i; j < i + 3; j++) noise.data[j] = noise.data[j]! + density;
      }
      c.putImageData(noise, 0, 0);
    },
    1.09,
  );
}
