import * as THREE from 'three/webgpu';
import type { VehiclePose } from '@/plugins/sdk';
import {
  bake,
  box,
  disc,
  finishes,
  frame,
  identity,
  rail,
  type Finishes,
} from './cockpit-hardware';
import { instruments } from './cockpit-instruments';
import { commandTable } from './bridge-command';
import { apron } from './bridge-apron';
import { weatherMetal } from './bridge-finish';
import { deck } from './bridge-deck';
import { mullions, pressureWindows } from './bridge-glass';
import { shell } from './bridge-shell';
import { seats } from './bridge-seats';
import { dutyCard } from './bridge-watch';
import { header } from './bridge-header';
import { stations } from './bridge-stations';
import { unwrapBridge } from './bridge-atlas';
import { createBridgeDisplay } from './bridge-display';
import { illuminate } from './bridge-light';
import type { ShipContext } from './spec';

function lintel(ctx: ShipContext, face: THREE.Group, m: Finishes, sign: number, top: number) {
  const corner = frame(face, [sign * top, 1518, 0]);
  if (ctx.id === 'corona') {
    const radius = 482;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 16;
      const b = ((i + 1) * Math.PI) / 16;
      const y0 = radius * (Math.sin(a) - 1);
      const y1 = radius * (Math.sin(b) - 1);
      const x0 = sign * (radius * (Math.cos(a) - 1) - y0 * (640 / 2803));
      const x1 = sign * (radius * (Math.cos(b) - 1) - y1 * (640 / 2803));
      rail(corner, m.fascia, [x0, y0, 97], [x1, y1, 97], 126, 196);
      rail(corner, m.satin, [x0, y0, 197], [x1, y1, 197], 61, 20);
    }
    return;
  }
  const heavy = ctx.id === 'nadir';
  const brace = rail(
    corner,
    m.carbon,
    [-sign * (heavy ? 45 : 15), heavy ? -425 : -260, 91],
    [-sign * (heavy ? 796 : 452), 54, 91],
    heavy ? 138 : 174,
    186,
    12,
  );
  box(brace, m.fascia, [0, 0, 92], [heavy ? 106 : 132, heavy ? 778 : 461, 37], 12);
  box(brace, m.accent, [0, 0, 111], [heavy ? 32 : 74, heavy ? 473 : 212, 8], 4);
  for (const h of [-1, 1]) {
    disc(brace, m.rubber, [0, h * (heavy ? 322 : 162), 108], 27, 12, 16);
    disc(brace, m.satin, [0, h * (heavy ? 322 : 162), 116], 17, 11, 6);
  }
}

function observationPort(ctx: ShipContext, body: THREE.Group, m: Finishes) {
  const face = frame(body, [0, 0, -5540]);
  box(face, m.liner, [0, -1409, 0], [11956, 486, 226], 21);
  box(face, m.rubber, [0, -1158, 25], [11956, 113, 234], 19);
  box(face, m.fascia, [0, -1201, 120], [11852, 164, 280], 26);
  box(face, m.satin, [0, -1258, 264], [11820, 26, 15], 7);
  box(face, m.liner, [0, 1755, 0], [11956, 410, 350], 34);
  box(face, m.rubber, [0, 1546, 7], [11932, 79, 227], 15);
  box(face, m.carbon, [0, 1611, 131], [11880, 148, 119], 13);
  for (const sign of [-1, 1]) {
    const { foot, top } = mullions[ctx.id];
    lintel(ctx, face, m, sign, top);
    const base = rail(face, m.rubber, [sign * foot, -1212, 0], [sign * top, 1591, 0], 203, 274, 24);
    const inset = frame(base, [0, 0, 99]);
    box(inset, m.fascia, [0, 0, 57], [164, 2900, 143], 22);
    box(inset, m.carbon, [0, 0, 122], [109, 2851, 32], 8);
    box(inset, m.satin, [-41 * sign, 0, 137], [12, 2303, 9], 3);
    for (const dir of [-1, 1]) {
      const collar = frame(inset, [0, dir * 1210, 80]);
      box(collar, m.liner, [0, 0, 0], [214, 456, 188], 31);
      box(collar, m.edge, [0, -135 * dir, 83], [168, 31, 36], 9);
      box(collar, m.accent, [0, -170 * dir, 78], [168, 17, 34], 5);
      for (const a of [-1, 1]) disc(collar, m.satin, [a * 57, 40, 96], 16, 11, 6);
    }
    const corner = frame(face, [sign * 5855, 0, 42]);
    box(corner, m.rubber, [0, 0, 0], [242, 3360, 265], 18);
    box(corner, m.fascia, [0, 0, 122], [206, 3360, 163], 29);
    box(corner, m.liner, [0, 0, 198], [144, 2950, 59], 11);
    box(corner, m.edge, [0, 0, 230], [18, 2540, 21], 5);
    for (let i = 0; i < 3; i++) {
      const x = sign * (1035 + i * 1912);
      if (i !== 0) {
        const vent = frame(face, [x, 1678, 198]);
        box(vent, m.liner, [0, 0, 0], [1690, 135, 128], 18);
        box(vent, m.rubber, [0, -16, 68], [1598, 72, 28], 9);
        for (const row of [-1, 1]) box(vent, m.fascia, [0, -16 + 16 * row, 87], [1554, 12, 25], 3);
        for (const strut of [-1, 0, 1]) box(vent, m.satin, [strut * 512, -16, 98], [12, 71, 12], 3);
      }
      box(face, m.carbon, [x, -1453, 137], [1794, 263, 109], 22);
      box(face, m.rubber, [x, -1453, 198], [1607, 180, 33], 9);
      for (let k = -3; k <= 3; k++)
        box(face, m.fascia, [x, -1453 + 23 * k, 215], [1597, 11, 14], 3);
      box(face, m.amber, [x, -1283, 187], [625, 9, 23], 3);
    }
    for (const side of [-1, 1]) {
      const x = sign * 4190 + side * 645;
      box(face, m.carbon, [x, -1132, 198], [178, 109, 185], 17);
      box(face, m.liner, [x, -1041, 210], [89, 128, 93], 17);
    }
    box(face, m.satin, [sign * 4190, -986, 208], [1432, 58, 58], 26);
    box(face, m.rubber, [sign * 4190, -986, 208], [1269, 69, 69], 29);
  }
}

function taskLamp(ctx: ShipContext, body: THREE.Group, root: THREE.Group, m: Finishes) {
  const cradle = frame(body, [0, 1618, 1340]);
  disc(cradle, m.liner, [0, 177, 0], 138, 48, 32).rotation.x = Math.PI / 2;
  disc(cradle, m.satin, [0, 152, 0], 123, 24, 32).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    box(cradle, m.fascia, [s * 106, 63, 0], [25, 163, 69], 11);
    const pin = frame(cradle, [s * 106, 0, 0], 0, (s * Math.PI) / 2);
    disc(pin, m.carbon, [0, 0, 0], 36, 41, 20);
    disc(pin, m.satin, [0, 0, 25], 19, 17, 6);
  }
  const lens = frame(cradle, [0, 0, 0], Math.atan2(1.99, -1.82));
  disc(lens, m.liner, [0, 0, 0], 85, 119, 32, 96);
  disc(lens, m.satin, [0, 0, 60], 98, 18, 32, 96);
  disc(lens, m.rubber, [0, 0, 70], 88, 13, 32);
  disc(lens, m.lamp, [0, 0, 76], 79, 6, 32);
  const lamp = ctx.bag.track(new THREE.SpotLight(0xffe5c4, 12, 4.6, 0.46, 0.82, 2));
  lamp.name = 'Bridge · chart light';
  lamp.position.set(0, 1.54, 1.268);
  lamp.target.position.set(0, -0.37, -0.48);
  root.add(lamp, lamp.target);
  return lamp;
}

export function bridgeComponents(ctx: ShipContext) {
  const root = new THREE.Group();
  root.name = 'Control room';
  const body = new THREE.Group();
  const m = finishes(ctx);
  const glass = instruments(ctx);
  deck(ctx, body, m);
  const ceiling = shell(ctx, body, m);
  const task = taskLamp(ctx, body, root, m);
  observationPort(ctx, body, m);
  apron(body, { ...m, satin: weatherMetal(ctx, identity[ctx.id].metal) }, ctx.id);
  const monitor = stations(ctx, body, m, glass.panel);
  const card = dutyCard(ctx);
  seats(body, m, card);
  const readout = header(ctx, body, m);
  const control = commandTable(ctx, root, body, m, glass.panel, glass.legends, card);
  return { root, body, m, glass, ceiling, task, monitor, readout, control };
}

export function createBridge(ctx: ShipContext) {
  const { root, body, m, glass, ceiling, task, monitor, readout, control } = bridgeComponents(ctx);
  const atlas = unwrapBridge(body);
  root.add(bake(body, ctx));
  const display = createBridgeDisplay(ctx, root);
  display.panel.visible = false;
  const light = illuminate(ctx, root, atlas, identity[ctx.id].lamp);
  const glassLight = pressureWindows(ctx, root, light);
  return {
    root,
    display,
    animate(pose: VehiclePose, altitudeM: number, yawRad: number) {
      control(pose);
      const daylight = THREE.MathUtils.smoothstep(ctx.lighting.sunElevation, -6, 19);
      glassLight(daylight);
      task.intensity = 4.3 + 8.7 * daylight;
      m.lamp.emissiveIntensity = 0.34 + 1.2 * daylight;
      ceiling.emissiveIntensity = 0.34 + 1.2 * daylight;
      readout(pose, yawRad);
      m.amber.emissiveIntensity = 0.33 + 1.03 * daylight;
      m.green.emissiveIntensity = 0.22 + 0.66 * daylight;
      const ship = root.parent?.parent;
      monitor(pose, altitudeM, yawRad, ship?.position ?? root.position, daylight);
      glass.update(pose, altitudeM, yawRad);
    },
  };
}
