import type { DisposableBag } from '@engine/core/disposable';
import type { FlightTelemetry } from '@/contracts';
import { createPaint } from '@engine/three/canvas-texture';
import { trackAttitude } from './attitude';

import {
  label,
  stroke,
  dial,
  id,
  horizon,
  compass,
  white,
  green,
  cyan,
  purple,
} from './jet-displays';

type C = CanvasRenderingContext2D;
function engines(c: C, f: FlightTelemetry) {
  label(c, 'ENGINE', 80, 22, white, 19);
  stroke(c, 34, 35, 128, 35);
  label(c, 'TAT  ' + Math.round(f.oatC + 16) + '°C', 345, 22, green);
  label(c, 'CLB', 454, 22, cyan);
  for (const [j, name, v] of [
    [0, 'N1', 28 + 64 * f.throttle],
    [1, 'EGT', 354 + 472 * f.throttle],
  ] as const) {
    const y = 116 + 112 * j;
    label(c, name, 256, y - 38, white, 19);
    label(c, j ? '°C' : '%', 256, y - 14, cyan);
    for (let i = 0; i < 2; i++) {
      const x = 119 + i * 272;
      const value = v * (1 + i * 0.0014);
      dial(c, x, y, 69, white, Math.PI, 2 * Math.PI, 3);
      dial(c, x, y, 69, '#fe4723', Math.PI * 1.94, Math.PI * 2, 5);
      for (let k = 0; k < 11; k++)
        stroke(
          c,
          x - 68 * Math.cos((k * Math.PI) / 10),
          y - 68 * Math.sin((k * Math.PI) / 10),
          x - 62 * Math.cos((k * Math.PI) / 10),
          y - 62 * Math.sin((k * Math.PI) / 10),
        );
      const a = (Math.PI * value) / (j ? 985 : 105);
      stroke(c, x, y, x - 67 * Math.cos(a), y - 67 * Math.sin(a), green, 4);
      label(c, value.toFixed(j ? 0 : 1), x, y + 13, green, 23);
    }
  }
  label(c, 'N2   %', 256, 273, cyan);
  label(c, 'FF   KG/H', 256, 302, cyan);
  for (let i = 0; i < 2; i++) {
    label(c, (64 + f.throttle * 30 + i * 0.2).toFixed(1), 120 + i * 270, 273, green, 20);
    label(c, id(950 + f.throttle * 2410 + i * 15), 120 + i * 270, 302, green, 20);
  }
  stroke(c, 12, 324, 500, 324, '#7a8993');
  label(c, 'S / F', 82, 352);
  label(c, f.flaps > 0.66 ? 'FULL' : f.flaps > 0.2 ? '1 + F' : 'CLEAN', 167, 352, green, 17);
  label(c, f.altMode === 'ALT' ? 'CRUISE' : 'FLIGHT', 410, 352, green, 17);
}

export function createAirbusDisplays(bag: DisposableBag) {
  const panel = createPaint(2560, 768, bag, false),
    fcu = createPaint(2048, 200, bag, false);
  const attitudeChanged = trackAttitude();
  let stamp = -1;
  function update(f: FlightTelemetry, elapsed: number, ap: boolean) {
    const full = stamp < 0 || elapsed <= stamp || elapsed - stamp >= 0.065;
    if (!attitudeChanged(f) && !full) return;
    const c = panel.ctx;
    [compass, horizon, engines, horizon, compass].forEach((fn, i) => {
      if (!full && fn !== horizon) return;
      c.save();
      c.translate(i * 512, 0);
      c.fillStyle = '#040810';
      c.fillRect(0, 0, 512, 384);
      fn(c, f, ap);
      c.restore();
    });
    panel.texture.needsUpdate = true;
    if (!full) return;
    stamp = elapsed;
    c.fillStyle = '#040810';
    c.fillRect(0, 384, 2560, 384);
    c.save();
    c.translate(0, 384);
    label(c, 'F-PLN    FROM', 22, 31, cyan, 19, 'left');
    c.fillText(f.locationTag, 218, 31, 271);
    stroke(c, 15, 60, 491, 60);
    for (const [column, value, x] of [
      ['TRK', id(f.headingDeg), 309],
      ['SPD', id(f.tasKt), 373],
      ['ALT', 'FL' + id(f.altFt / 100), 455],
    ] as const) {
      label(c, column, x, 84, white, 17);
      label(c, value, x, 120, green, 17);
    }
    const position = f.locationLabel.trim().toUpperCase();
    const waypoint = f.activeWaypoint.trim().toUpperCase();
    label(c, 'WAYPOINT', 22, 84, white, 17, 'left');
    c.fillStyle = green;
    c.fillText(position, 22, 120, 254);
    if (waypoint && waypoint !== position) c.fillText(waypoint, 22, 170, 467);
    label(c, 'GPS PRIMARY', 251, 259, green, 21);
    label(c, '< RETURN', 17, 309, cyan, 18, 'left');
    label(c, 'DIRECT TO >', 492, 309, purple, 18, 'right');
    c.restore();
    const d = fcu.ctx;
    d.fillStyle = '#303944';
    d.fillRect(0, 0, 2048, 200);
    for (const [i, name, value] of [
      [0, 'BARO', 'STD'],
      [1, 'HDG', id(f.headingDeg)],
      [2, 'SPD', id(f.iasKt)],
      [3, 'ALT', id(f.selectedAltM / 0.3048, 5)],
      [4, 'V / S', String(Math.round(f.vsiFpm / 100) * 100)],
      [5, 'BARO', 'STD'],
    ] as const) {
      const x = [160, 454, 748, 1238, 1596, 1883][i]!;
      d.fillStyle = '#0b1015';
      d.fillRect(x - 95, 19, 190, 63);
      label(d, value, x, 53, '#f5ebc4', 49);
      label(d, name, x, 104, white, 18);
    }
    label(d, ap ? 'AP 1' : 'FD', 1012, 49, green, 36);
    for (let i = 0; i < 14; i++)
      label(
        d,
        [
          'CSTR',
          'WPT',
          'VOR.D',
          'NDB',
          'ARPT',
          'LOC',
          'A/THR',
          'EXPED',
          'APPR',
          'CSTR',
          'WPT',
          'VOR.D',
          'NDB',
          'ARPT',
        ][i]!,
        72 + i * 146,
        178,
        white,
        15,
      );
    fcu.texture.needsUpdate = true;
  }
  return { update, screen: panel.texture, readout: fcu.texture };
}
