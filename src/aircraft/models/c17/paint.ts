import { LIVERIES, type AircraftFinish } from '@/config/liveries.catalog';
import { emblem, lettering, sponsor, title } from '../../markings';
import type { PaintRig, Surface } from '../../flight-livery';

import { line, joint, hatch, stains } from '../../panel-markings';

type Pen = CanvasRenderingContext2D;
const ink = '#272e36';

function fuselage(c: Pen, finish: AircraftFinish, tag: string) {
  const { base, trim, shadow } = LIVERIES[finish.livery];
  const stock = finish.livery === 'ash';
  c.fillStyle = stock ? base : '#d7dadd';
  c.fillRect(0, 0, 4096, 1536);
  for (const port of [true, false]) {
    c.save();
    c.translate(port ? 0 : 4096, port ? 384 : 1152);
    c.scale(((port ? 1 : -1) * 4096) / 50, 1536 / 16);
    c.beginPath();
    c.rect(0, -4, 50, 8);
    c.clip();
    const shade = c.createLinearGradient(0, -4, 0, 4);
    shade.addColorStop(0, '#d5dce426');
    shade.addColorStop(0.42, '#d5dce409');
    shade.addColorStop(0.73, '#292b3610');
    shade.addColorStop(1, '#27253230');
    c.fillStyle = shade;
    c.fillRect(0, -4, 50, 8);
    if (!stock) {
      c.save();
      c.fillStyle = base;
      c.beginPath();
      c.moveTo(0, 1.34);
      c.bezierCurveTo(18, 2, 32, 1, 44, -3);
      c.lineTo(50, -4);
      c.lineTo(50, 4);
      c.lineTo(0, 4);
      c.fill();
      c.strokeStyle = trim;
      c.lineWidth = 0.17;
      c.stroke();
      c.restore();
    }
    for (let s = 2.92; s < 48; s += 1.19) joint(c, s, -4, s, 4, 0.009);
    for (const y of [-2.794, -1.961, -0.794, 0.153, 1.288, 2.39, 3.063])
      joint(c, 1.149, y, 47, y, 0.009);
    for (let j = 0; j < 21; j++) {
      const x = 6.7 + j * 1.18;
      c.fillStyle = j % 3 === 0 ? '#dbd0c20b' : '#15202a08';
      c.fillRect(x, -2.795, 1.15, 0.813);
      c.fillRect(x, 1.288, 1.151, 1.073);
    }
    for (const x of [4.418, 8.878, 12.682, 19.448, 24.941, 29.18]) {
      joint(c, x, -3.392, x, 3.391, 0.018);
    }
    for (const s of [6.411, 20.38, 22.85, 27.65, 31.46]) {
      const y = s > 30 ? -0.319 : s > 27 ? -0.071 : 1.347;
      const w = s < 8 ? 1.19 : 0.847;
      hatch(c, s, y, w, 1.965, 0.131);
      if (s > 18 && s < 24) hatch(c, s, y + 0.295, 0.461, 0.967, 0.046);
      c.fillStyle = '#3d4145';
      c.fillRect(s - 0.26, y - 0.172, 0.263, 0.051);
      c.fillStyle = '#cdc3a5';
      c.fillRect(s - 0.24, y - 0.167, 0.169, 0.025);
      for (const h of [-0.73, -0.59, 0.57, 0.692])
        line(c, s - w / 2 - 0.033, y + h, s - w / 2 + 0.119, y + h, 0.043);
    }
    for (const [x, y] of [
      [3.48, 1.572],
      [9.97, -2.89],
      [11.64, 1.887],
      [16.1, 2.142],
      [24.3, 0.127],
      [35.1, -2.87],
      [43.61, -2.24],
    ] as const)
      hatch(c, x, y, 0.647, 0.432);
    for (const x of [10.913, 17.85, 25.672]) {
      hatch(c, x, 1.033, 0.714, 0.329, 0.024);
      for (let i = 0; i < 8; i++)
        line(c, x - 0.277 + i * 0.079, 0.946, x - 0.314 + i * 0.079, 1.134, 0.034, '#293443ad');
    }
    joint(c, 29.142, 2.239, 42.181, -1.04, 0.042);
    joint(c, 35.192, 0.76, 35.192, 3.38, 0.041);
    for (const x of [1.61, 5.293, 6.4, 9.13, 17.33, 23.535, 29.67, 31.988, 34.03]) {
      c.fillStyle = '#30323299';
      c.fillRect(x, 0.09, 0.232, 0.035);
      c.fillRect(x, 0.151, 0.179, 0.019);
      c.fillStyle = '#dfbc55';
      c.fillRect(x - 0.06, 0.097, 0.039, 0.068);
    }
    for (const x of [4.45, 9.27, 13.124, 28.81, 37.45]) {
      c.save();
      c.translate(x, -0.741);
      c.rotate(-0.117);
      const trail = c.createLinearGradient(0, 0, 3.09, 0);
      trail.addColorStop(0, '#22181123');
      trail.addColorStop(1, '#39241000');
      c.fillStyle = trail;
      for (let i = 0; i < 17; i++)
        c.fillRect(0, Math.sin(i * 23.12) * 0.066, 1.72 + 1.3 * Math.cos(i), 0.008);
      c.restore();
    }
    stains(c, port ? 17233 : 17931, 49, 7.25, 1248);
    if (!port) {
      c.translate(50, 0);
      c.scale(-1, 1);
    }
    const at = (s: number) => (port ? s : 50 - s);
    title(c, finish.airline, at(9.976), -1.268, 6.413, 0.629, ink, stock ? shadow : trim);
    lettering(c, tag.slice(-4), at(2.828), 0.507, 1.565, 0.495, ink);
    lettering(c, 'C–17A', at(2.838), 0.947, 1.18, 0.242, ink);
    lettering(c, 'RESCUE', at(4.788), -0.316, 0.619, 0.105, ink);
    emblem(c, finish.airline, at(33.574), -1.49, 1.193, 1.012, ink, shadow);
    sponsor(c, 'github', finish.github, at(14.651), -0.112, 3.492, 0.334, 'airliner', trim);
    sponsor(c, 'x', finish.x, at(29.382), -1.583, 3.011, 0.317, 'airliner', trim);
    c.restore();
  }
}

function tail(c: Pen, finish: AircraftFinish, tag: string) {
  const { base, trim, foil, shadow } = LIVERIES[finish.livery];
  const stock = finish.livery === 'ash';
  c.fillStyle = base;
  c.fillRect(0, 0, 3072, 1024);
  for (const port of [true, false]) {
    c.save();
    c.translate(port ? 0 : 3072, 1024);
    c.scale(((port ? 1 : -1) * 3072) / 40, 1024 / 11);
    c.fillStyle = stock ? '#202e42' : shadow;
    c.fillRect(0, -9.18, 20, stock ? 0.787 : 1.071);
    c.fillStyle = trim;
    if (stock) {
      c.fillRect(0, -9.18, 20, 0.031);
      c.fillRect(0, -8.434, 20, 0.031);
    } else c.fillRect(0, -9.013, 20, 0.745);
    for (let j = 0; j < 10; j++) joint(c, 0, -j, 20, -j);
    for (let j = 0; j < 9; j++) joint(c, j * 1.92, 0, j * 1.92 + 6.8, -10);
    c.translate(0, -5);
    stains(c, 2145, 19, 11, 434);
    c.translate(0, 5);
    if (!port) {
      c.translate(20, 0);
      c.scale(-1, 1);
    }
    const at = (s: number) => (port ? s - 33 : 53 - s);
    lettering(c, tag, at(43.63), -3.18, 2.422, 0.512, stock ? ink : foil);
    lettering(c, 'TF', at(44.063), -4.342, 1.482, 1.088, stock ? ink : foil);
    lettering(c, 'AIRLIFT', at(46.557), -8.778, 3.421, 0.439, stock ? foil : ink);
    emblem(c, finish.airline, at(45.083), -6.737, 1.801, 1.337, stock ? ink : foil, trim);
    c.restore();
  }
}

function wings(c: Pen) {
  c.fillStyle = '#8d9499';
  c.fillRect(0, 0, 2048, 1536);
  c.save();
  c.scale(2048 / 26, 1536 / 19);
  const ahead = (x: number) => 0.805 + x * 0.546;
  const aft = (x: number) => 12.11 + x * 0.199;
  for (let i = 0; i < 27; i++) {
    joint(c, i + 0.173, ahead(i) + 0.155, i + 0.173, aft(i));
    if (i % 3 === 0) {
      hatch(c, i + 0.591, ahead(i) + 1.383, 0.457, 0.327, 0.14);
      c.fillStyle = '#53596216';
      c.fillRect(i + 0.172, ahead(i) + 0.772, 0.992, 0.652);
    }
  }
  for (const t of [0.073, 0.171, 0.347, 0.682, 0.719, 0.92])
    joint(c, 0, 0.805 + t * 11.302, 26, ahead(26) + t * (aft(26) - ahead(26)), 0.019);
  line(c, 3.53, 4.23, 21.806, 13.571, 0.047);
  c.translate(0, 10);
  stains(c, 6629, 26, 18, 605);
  c.restore();
}

function nacelle(c: Pen) {
  c.fillStyle = '#858e95';
  c.fillRect(0, 0, 768, 1536);
  c.save();
  c.scale(768 / 4.5, 1536 / 9);
  line(c, 0.361, 0, 0.361, 9, 0.023, '#783733');
  for (const x of [1.114, 2.06, 3.278, 4.326]) {
    c.setLineDash([0.016, 0.069]);
    line(c, x - 0.05, 0, x - 0.05, 9, 0.018, '#242932ad');
    c.setLineDash([]);
  }
  for (const side of [1, -1]) {
    c.save();
    c.translate(0, side > 0 ? 0 : 4.5);
    c.scale(1, side);
    joint(c, 0.219, 1.325, 4.33, 1.325);
    joint(c, 1.117, 0.203, 4.33, 0.203);
    hatch(c, 1.612, 0.696, 0.54, 0.376, 0.055);
    for (const x of [1.42, 1.746]) line(c, x, 0.882, x + 0.061, 0.882, 0.035, ink);
    line(c, 1.542, 0.607, 1.682, 0.607, 0.03, ink);
    hatch(c, 2.635, 0.78, 0.478, 0.495, 0.049);
    for (let i = 0; i < 5; i++)
      line(c, 2.472 + i * 0.071, 0.693, 2.514 + i * 0.071, 0.874, 0.032, ink);
    line(c, 0.533, 0.41, 0.728, 0.41, 0.038, '#4c4141');
    line(c, 0.533, 0.356, 0.656, 0.356, 0.016, ink);
    c.restore();
    c.save();
    c.translate(0, 6.75);
    c.scale(1, side);
    joint(c, 0.211, 1.541, 4.34, 1.541);
    joint(c, 1.114, 0.448, 4.34, 0.448);
    hatch(c, 1.673, 1.062, 0.437, 0.324, 0.053);
    line(c, 1.615, 1.122, 1.732, 1.122, 0.03, ink);
    for (const x of [1.363, 1.88, 2.421, 2.945, 3.532, 3.935]) {
      line(c, x, 0.385, x + 0.081, 0.385, 0.133, '#343840');
      line(c, x, 0.39, x + 0.065, 0.39, 0.084, '#9ca6ae');
    }
    c.restore();
  }
  const shadow = c.createLinearGradient(0, 1.671, 0, 2.829);
  shadow.addColorStop(0, '#19213000');
  shadow.addColorStop(0.5, '#19213069');
  shadow.addColorStop(1, '#19213000');
  c.fillStyle = shadow;
  c.fillRect(1.04, 1.671, 3.305, 1.158);
  c.translate(0, 4.5);
  stains(c, 12479, 4.6, 9, 263);
  c.restore();
}

function fairing(c: Pen) {
  c.fillStyle = '#848c95';
  c.fillRect(0, 0, 704, 1536);
  c.save();
  c.translate(352, 0);
  c.scale(704 / 8, 1536 / 20);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    joint(c, 0.392, 0, 0.392, 20);
    joint(c, 1.97, 3.49, 1.97, 15.1);
    joint(c, 1.97, 15.1, 0.42, 19.667);
    joint(c, 0.42, 18.12, 3.34, 10.27, 0.016);
    for (const s of [3.783, 5.21, 7.398, 9.263, 11.395, 13.497, 16.212]) {
      joint(c, 0.393, s, 3.79, s, 0.01);
    }
    hatch(c, 1.17, 13.906, 0.491, 0.287, 0.064);
    hatch(c, 1.37, 4.679, 0.447, 0.82, 0.057);
    c.restore();
  }
  for (const s of [1.64, 3.33, 5.74, 7.6, 13.41, 17.9]) hatch(c, 0, s, 0.729, 0.974);
  c.translate(-4, 10);
  stains(c, 58439, 8, 20, 535);
  c.restore();
}

function mount(c: Pen) {
  c.fillStyle = '#818a91';
  c.fillRect(0, 0, 1024, 320);
  c.save();
  c.scale(1024 / 10, 320 / 3);
  for (const x of [1.48, 2.08, 3.29, 4.411, 5.421, 6.672, 8.03]) joint(c, x, 0, x, 3, 0.017);
  joint(c, 2.1, 1.42, 7.37, 0.86);
  joint(c, 2.1, 1.917, 7.37, 2.33);
  hatch(c, 5.94, 1.55, 0.802, 0.613, 0.06);
  hatch(c, 4.933, 1.437, 0.689, 0.463, 0.041);
  for (let i = 0; i < 8; i++)
    line(c, 5.643 + i * 0.084, 1.414, 5.703 + i * 0.084, 1.642, 0.039, '#3b4248');
  c.translate(0, 1.5);
  stains(c, 77631, 10, 3, 182);
  c.restore();
}

export function transportRig(tag: string): PaintRig {
  return {
    surfaces: new Map<string, Surface>([
      ['Skin', { width: 4096, height: 1536, draw: (c, f) => fuselage(c, f, tag) }],
      ['Fin', { width: 3072, height: 1024, field: 'airline', draw: (c, f) => tail(c, f, tag) }],
      ['Wing', { width: 2048, height: 1536, field: 'paint', draw: wings }],
      ['Pylon', { width: 1024, height: 320, field: 'paint', draw: mount }],
      ['Saddle', { width: 704, height: 1536, field: 'paint', draw: fairing }],
      ['Cowl', { width: 768, height: 1536, field: 'paint', draw: nacelle }],
    ]),
  };
}
