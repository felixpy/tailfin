import * as THREE from 'three/webgpu';
import { jambs } from './corona-balconies';
import { fitLoggias } from './corona-loggias';
import { resortBay, terraces, suiteWindows } from './corona-terraces';
import { socketWall } from './corona-sockets';
import { bakeShadows } from './corona-shadow';
import { apron } from './corona-apron';
import { districts } from './corona-districts';
import { colonnade } from './corona-roof';
import { deck } from './corona-deck';
import { command } from './corona-command';
import { intakes } from './corona-intakes';
import { spine } from './corona-spine';
import { trusses } from './corona-trusses';
import { thrusters } from './corona-engines';
import { surfaces, finishes, type Surfaces } from './corona-finishes';
import { casing, radial, sweep, tau, tone, type Section } from './corona-geometry';
import type { Ship, ShipContext } from './spec';

const wallPitch = tau / 128;
const innerGap = 0.00084;
const facets = 5;
const innerRadius = (span: number) => 1100 / Math.cos(span / (2 * facets));
const landingSpan = wallPitch - 0.00014;
const crown: Section[] = [
  [12.1, 19.7, 0.78],
  [7.4, 18.3],
  [2.5, 15.5],
  [1.07, 13.83],
  [0.41, 12.7],
  [0.22, 12.2],
];
const revealRail: Section[] = [
  [0.22, 12.2],
  [0.35, 11.86, 0.92],
  [0.94, 11.69, 0.31],
  [0.94, 9.84, 0.52],
  [0.26, 9.62, 0.96],
];
const nosing: Section[] = [
  [0.26, 9.62],
  [0.06, 9.53],
  [0, 9.3],
];
const eyebrow: Section[] = [
  [0, 9.3],
  [0, 8.4],
];
const chin: Section[] = [
  [0, -8.6],
  [0, -10],
  [1.35, -12.7, 0.92],
  [5.5, -16.1, 0.89],
  [15, -19.4, 0.76],
  [25, -20.57, 0.62],
  [30, -20.3, 0.45],
];
const seal: Section[] = [
  [11.9, 18.64, 0.67],
  [3.2, 14.94],
  [1.46, 8.3, 0.72],
  [1.46, -8.94, 0.65],
  [0.178, -9.12, 0.73],
  [0.178, -9.92],
  [1.492, -12.55],
  [5.607, -15.943, 0.88],
  [15.06, -19.208, 0.76],
  [25, -20.366, 0.62],
  [29.98, -20.105, 0.45],
];
const reveal = 1.1;
const windowTop = 7.16;
const windowBottom = -7.47;
const upper: Section[] = [...eyebrow, [0.53, 7.71, 0.62], [reveal, windowTop, 0.49]];
const lower: Section[] = [[reveal, windowBottom, 0.54], [0.52, -7.89, 0.68], ...chin];
const solid: Section[] = [
  ...eyebrow.slice(0, -1),
  [0, 0.75],
  [0.23, 0.44, 0.41],
  [0, 0.04],
  ...chin.slice(1),
];

function wall(outer: boolean, line: Section[], span = wallPitch - innerGap): Section[] {
  if (outer) return line.map(([d, y, t = 1]) => [1600 - d, y, t]);
  return line.map(([d, y, t = 1]): Section => [innerRadius(span) + d, y, t]).toReversed();
}

function cabins(s: Surfaces, i: number, outer: boolean, angle: number, length: number) {
  const band = (top: number, bottom: number) =>
    wall(outer, [
      [reveal, top],
      [reveal, bottom],
    ]);
  const direction = outer ? 1 : -1;
  const edge = outer ? 1600 : innerRadius(length);
  const front = {
    angle: angle + length / 2,
    span: length,
    steps: facets,
    direction,
    glass: edge - direction * 0.44,
  };
  const bays = (outer ? 4 : 3) * facets;
  const sill = (top: number, bottom: number) =>
    wall(outer, [
      [reveal, top, 0.56],
      [0.34, top],
      [0.26, top - 0.085],
      [0.26, bottom],
      [reveal, bottom, 0.52],
    ]);
  const depth = outer ? 0xc8b69f : 0xe1d3c0;
  sweep(s.glass, 0x203843, band(windowTop, 4.85), angle, length, facets);
  sweep(s.alloy, 0x967b57, sill(4.85, 4.52), angle, length, facets);
  sweep(s.suites, depth, band(4.52, 0.32), angle, length, facets, suiteWindows(i, 4, bays, outer));
  sweep(s.paint, 0xc9c5b9, sill(0.32, -0.74), angle, length, facets);
  sweep(
    s.suites,
    depth,
    band(-0.74, -4.97),
    angle,
    length,
    facets,
    suiteWindows(i, 5, bays, outer),
  );
  sweep(s.alloy, 0x91816d, sill(-4.97, -5.23), angle, length, facets);
  sweep(s.glass, 0x172a3a, band(-5.23, windowBottom), angle, length, facets);
  jambs(s, front, edge - direction * reveal, -4.97, 4.52, bays);
}

function vents(s: Surfaces, a: number) {
  casing(s.alloy, 0xa6a49d, a, 0, -1.4, [
    [1598.7, 30, 11, 2.5],
    [1600.8, 28, 10, 2.1],
  ]);
  casing(s.carbon, 0x18202b, a, 0, -1.4, [
    [1600.6, 26, 8.2, 1.8],
    [1601.13, 25, 7.7, 1.5],
  ]);
  for (let j = -3; j <= 3; j++) {
    casing(s.alloy, 0x757982, a, j * 3, -1.2, [
      [1601, 1.22, 7.8, 0.37],
      [1602.3, 0.83, 6.4, 0.22],
    ]);
  }
}

function servicePort(s: Surfaces, a: number, tint: number) {
  casing(s.carbon, 0x41464b, a, 0, -0.62, [
    [1599.2, 15, 9, 1.2],
    [1600.36, 14.5, 8.55, 1.14],
  ]);
  casing(s.ceramic, tint, a, 0, -0.62, [
    [1600.1, 13.5, 7.6, 0.9],
    [1601.02, 12.4, 6.4, 0.9],
  ]);
  for (const h of [-2.1, 1.08]) {
    casing(s.alloy, 0x6f706c, a, -5.68, h, [
      [1600.28, 1.52, 1.81, 0.26],
      [1601.3, 1.23, 1.54, 0.24],
    ]);
  }
  casing(s.alloy, 0x424951, a, 3.95, -0.66, [
    [1600.83, 1.65, 3.69, 0.26],
    [1601.5, 1.52, 3.44, 0.22],
  ]);
}

function sides(s: Surfaces, outer: boolean) {
  const gap = outer ? 0.00069 : innerGap;
  const length = wallPitch - gap;
  const insert = wall(outer, seal);
  const flashing = wall(outer, [
    [0.14, -9.052],
    [0.056, -9.985],
    [1.399, -12.668],
    [5.529, -16.047, 0.91],
    [15.02, -19.336, 0.82],
    [25, -20.5, 0.64],
    [30, -20.23, 0.48],
  ]);
  const top = wall(outer, upper);
  const foot = wall(outer, lower);
  const skin = wall(outer, solid);
  const canopy = wall(false, eyebrow);
  const sill = wall(false, chin.slice(1));
  const header = wall(false, eyebrow, landingSpan);
  const skirt = wall(false, chin.slice(1), landingSpan);
  const band = (profile: Section[]) =>
    [wall(outer, profile, length), wall(outer, profile, landingSpan)] as const;
  const caps = band(crown);
  const rails = band(revealRail);
  const edges = band(nosing);
  for (let i = 0; i < 128; i++) {
    const j = i % 16;
    const center = i * wallPitch;
    const start = center - length / 2;
    const station = Math.min(i, 128 - i);
    const departure = Math.min(station, Math.abs(i - 16));
    const bay = station % 16;
    const bank = Math.floor(station / 16);
    const light = 0.977 + Math.sin(i * 23.16) * 0.038 + (bay > 5 && bay < 11 ? -0.063 : 0);
    const tint = tone(outer ? 0xe1dfd9 : 0xd9dbd9, light);
    const stern = Math.abs(i - 64) <= 3;
    const fore = i < 3 || i > 125;
    const glazed = outer
      ? !stern &&
        !fore &&
        ((bay >= 1 && bay <= (bank === 1 ? 3 : 4)) || (bay >= 12 && bay <= (bank === 2 ? 15 : 14)))
      : (j >= 4 && j <= 8) || (j >= 12 && j <= 13);
    const u = i % 3 === 1 ? -1 : 1;
    const offset = station % 3 === 1 ? 0.29 : station % 3 === 2 ? 0.57 : 0;
    sweep(s.alloy, 0x515962, insert, start - gap - 0.00013, gap + 0.00026, 1, { u: 0.021, v: 1.3 });
    const joint = start - gap / 2;
    const half = gap * 0.372;
    sweep(s.paint, 0xbebbb4, flashing, joint - half, 2 * half, 1, { smooth: true });
    const backing = outer ? insert.slice(-flashing.length) : insert.slice(0, flashing.length);
    for (const sign of [-1, 1]) {
      const a = joint + sign * half;
      const at = ([r, h]: Section) => radial(a, r, h);
      for (let k = 1; k < flashing.length; k++) {
        const edge = [at(flashing[k - 1]!), at(flashing[k]!), at(backing[k]!), at(backing[k - 1]!)];
        s.alloy.face(0x797468, sign < 0 ? edge : edge.toReversed());
      }
    }
    const zone = outer ? undefined : resortBay(i);
    const entry = !outer && departure <= 2 ? 1 : 0;
    const span = entry ? landingSpan : length;
    const left = center - span / 2;
    for (const sign of [-1, 1]) {
      const a = center + (sign * span) / 2;
      const panel = wall(outer, chin.slice(1), span);
      const gasket = outer ? insert.slice(-panel.length) : insert.slice(0, panel.length);
      const at = ([r, h]: Section) => radial(a, r, h);
      for (let k = 1; k < panel.length; k++) {
        const face = [at(panel[k - 1]!), at(panel[k]!), at(gasket[k]!), at(gasket[k - 1]!)];
        s.paint.face(0x919a9a, sign < 0 ? face : face.toReversed());
      }
    }
    sweep(s.ceramic, tint, caps[entry], left, span, facets, {
      u,
      v: 0.41,
      shiftV: offset,
      smooth: true,
    });
    sweep(s.alloy, 0x344858, rails[entry], left, span, facets, { u, v: 0.11 });
    sweep(s.alloy, 0xc3a978, edges[entry], left, span, facets, { u, v: 0.015, smooth: true });
    if (zone) {
      sweep(s.ceramic, tint, canopy, start, length, facets, { u, v: 0.027, shiftV: offset });
      sweep(s.ceramic, tint, sill, start, length, facets, {
        u,
        v: 0.94,
        shiftV: 0.47 + offset,
        smooth: true,
      });
      terraces(s, i, zone, { span: length, facets, bottom: sill.at(-1)!, top: canopy[0]! });
    } else if (glazed) {
      sweep(s.ceramic, tint, top, start, length, facets, { u, v: 0.076, shiftV: offset });
      sweep(s.ceramic, tint, foot, start, length, facets, {
        u,
        v: 1.01,
        shiftV: 0.43 + offset,
        smooth: true,
      });
      cabins(s, i, outer, start, length);
    } else if (entry) {
      sweep(s.paint, tint, header, left, landingSpan, facets);
      sweep(s.paint, tone(tint, 0.82), skirt, left, landingSpan, facets, { smooth: true });
      socketWall(s, tint, center, landingSpan, facets, departure);
    } else {
      sweep(s.ceramic, tint, skin, start, length, facets, { u, v: 1.53, shiftV: offset });
      if (outer && bay === (bank % 2 ? 11 : 5)) vents(s, center);
      if (outer && bay === (bank % 2 ? 5 : 11))
        servicePort(s, center, bank === 0 || bank === 3 ? 0xc38d5b : 0xb5b5ad);
    }
  }
}

export function buildShip(ctx: ShipContext): Ship {
  const exterior = new THREE.Group();
  exterior.name = 'Corona';
  const materials = finishes(ctx);
  const s = surfaces(materials);
  deck(s);
  colonnade(s);
  districts(s);
  sides(s, true);
  sides(s, false);
  exterior.add(...command(ctx, s, materials));
  const liftMounts = spine(s);
  intakes(s);
  apron(s);
  trusses(s);
  const spin = thrusters(ctx, exterior, s, materials, liftMounts);
  for (const part of Object.values(s))
    part.attach(ctx, exterior, part !== s.lit && part !== s.beacon && part !== s.windscreen);
  bakeShadows(ctx, exterior, materials);
  fitLoggias(ctx, exterior, s);
  return {
    exterior,
    animate({ dt, elapsed, throttle, speedMps, verticalSpeedMps }) {
      spin(dt, throttle, speedMps, verticalSpeedMps);
      materials.clock.value = elapsed;
      const peak = ctx.reduceFlashes() ? 0.3 : Math.pow(Math.max(Math.cos(elapsed * 3.2), 0), 12);
      materials.beacon.color.setScalar(2.3 + 5.3 * peak);
    },
  };
}
