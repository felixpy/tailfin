import { shipNames } from '@/plugins/sdk/orbital-names';
import * as T from 'three/webgpu';
import type { VehicleContext } from '@/plugins/sdk';
import { consoleAnchor, consolePitch } from './capsule-model-cabin';
import { createDirector } from './capsule-director';
import type { CapsuleReadings } from './capsule-model';

const white = '#e6f5f6',
  green = '#6bccbd',
  blue = '#8cbbcf',
  orange = '#ff9f57';

function draw(c: CanvasRenderingContext2D, s: CapsuleReadings, downlink: boolean) {
  const letter = (
    x: number,
    y: number,
    label: string,
    size: number,
    ink = blue,
    align: CanvasTextAlign = 'left',
  ) => {
    c.font = '600 ' + size + 'px Menlo, monospace';
    c.textAlign = align;
    c.fillStyle = ink;
    c.fillText(label, x, y);
  };
  const line = (x: number, y: number, u: number, v: number, ink: string, w = 2) => {
    c.strokeStyle = ink;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  };
  const circle = (x: number, y: number, r: number, ink: string, w = 2) => {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.lineWidth = w;
    c.strokeStyle = ink;
    c.stroke();
  };
  c.fillStyle = '#051320';
  c.fillRect(0, 0, 1024, 260);
  if (downlink) {
    const sink = s.landed ? (s.landingSpeed ?? 0) : Math.max(0, s.sink ?? s.speed);
    const drift = Math.sqrt(Math.max(0, s.speed * s.speed - sink * sink));
    const miss = Math.hypot(s.offsetX, s.offsetZ);
    const readout = (
      x: number,
      y: number,
      name: string,
      unit: string,
      value: number,
      ink = white,
    ) => {
      letter(x, y, name, 24, blue);
      letter(x + 207, y, unit, 23, green, 'right');
      letter(x - 2, y + 67, value.toFixed(value < 100 ? 1 : 0), 58, ink);
    };
    readout(23, 40, 'HEIGHT', 'M', Math.max(0, s.range));
    readout(23, 169, 'OFFSET', 'M', miss, miss < 2 ? green : orange);
    readout(794, 40, s.landed ? 'CONTACT' : 'SINK', 'M/S', sink);
    readout(794, 169, 'DRIFT', 'M/S', drift);
    for (const x of [22, 793]) line(x, 129, x + 208, 129, '#416173');
    return;
  }
  c.fillStyle = '#112d3b';
  c.fillRect(0, 0, 1024, 42);
  const landing = s.range < 5000;
  const phase = s.landed
    ? 'LANDED'
    : s.thrust > 0.01
      ? 'RETRO'
      : s.chute > 0.01
        ? 'CHUTE'
        : s.heat > 0.05
          ? 'ENTRY'
          : 'DESCENT';
  letter(20, 31, shipNames.selene.code, 25, white);
  letter(205, 31, phase, 25, s.heat > 0.5 && !s.landed ? orange : green);
  letter(512, 31, s.chute > 0 || s.landed ? 'DECK' : 'AIM', 23, white, 'center');
  letter(697, 31, 'VELOCITY', 24, white);
  letter(1001, 31, 'M/S', 24, green, 'right');
  const altitude = landing ? Math.max(0, s.range) : Math.max(0, s.altitude);
  const kilo = altitude >= 10000;
  const meters = kilo ? altitude / 1000 : altitude;
  letter(22, 83, landing ? 'DECK HEIGHT' : 'ALTITUDE', 25);
  letter(353, 83, kilo ? 'KM' : 'M', 25, green, 'right');
  letter(19, 157, meters.toFixed(kilo || meters < 100 ? 1 : 0), 72, white);
  letter(692, 129, s.speed.toFixed(s.speed < 100 ? 1 : 0), 71, white);
  letter(701, 175, 'HEAT SHIELD', 24);
  letter(1001, 175, Math.round(s.heat * 100) + '%', 24, s.heat > 0.6 ? orange : green, 'right');
  for (let i = 0; i < 24; i++) {
    c.fillStyle = i < s.heat * 24 ? (i > 14 ? orange : green) : '#203f4b';
    c.fillRect(700 + i * 12.7, 190, 10, 27);
  }
  line(376, 56, 376, 234, '#476272');
  line(655, 56, 655, 234, '#476272');
  const error = Math.hypot(s.offsetX, s.offsetZ);
  const scale = Math.max(10, Math.pow(10, Math.ceil(Math.log10(Math.max(1, error)))));
  const dx = (s.offsetX * 75) / scale,
    dy = (s.offsetZ * 75) / scale;
  for (const radius of [25, 50, 75]) circle(512, 144, radius, '#375e6c');
  line(407, 144, 617, 144, '#517989');
  line(512, 58, 512, 231, '#517989');
  circle(512, 144, 8, green, 4);
  const tx = 512 - dx,
    ty = 144 - dy;
  const marker = error < 2 ? green : orange;
  line(tx - 15, ty, tx + 15, ty, marker, 5);
  line(tx, ty - 15, tx, ty + 15, marker, 5);
  letter(20, 216, 'OFFSET', 24);
  letter(
    349,
    216,
    error >= 1000 ? (error / 1000).toFixed(1) + ' KM' : error.toFixed(error < 100 ? 1 : 0) + ' M',
    31,
    white,
    'right',
  );
}

export function instruments(ctx: VehicleContext, cabin: T.Group, deck?: T.Group) {
  const screen = document.createElement('canvas');
  screen.width = 1024;
  screen.height = 260;
  const c = screen.getContext('2d')!;
  const map = ctx.bag.track(new T.CanvasTexture(screen));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const panel = ctx.bag.track(
    new T.MeshBasicMaterial({ name: 'Selene · descent computer', map, toneMapped: false }),
  );
  const face = ctx.bag.track(new T.PlaneGeometry(0.676, 0.172).translate(0, 0, 0.0164));
  const mesh = new T.Mesh(face, panel);
  mesh.position.set(...consoleAnchor);
  mesh.rotation.x = consolePitch;
  mesh.name = panel.name;
  cabin.add(mesh);
  const director = deck ? createDirector(ctx, deck) : undefined;
  if (director) mesh.add(director.screen);
  let close = false;
  let last = Number.NEGATIVE_INFINITY,
    landed = false;
  function update(s: CapsuleReadings, attitude: T.Quaternion) {
    const downlink = director?.update(s, attitude) ?? false;
    if (downlink === close && s.landed === landed && s.elapsed >= last && s.elapsed - last < 0.095)
      return;
    last = s.elapsed;
    landed = s.landed;
    close = downlink;
    draw(c, s, downlink);
    map.needsUpdate = true;
  }
  return { map, update, panel: mesh };
}
