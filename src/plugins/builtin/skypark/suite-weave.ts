import * as T from 'three/webgpu';
import { mix, positionLocal, texture, uv, vec2, vec3 } from 'three/tsl';
import type { ShipContext, ShipId } from './spec';
import type { Stock } from './suite-kit';
import { venation, infusion, underBook, azimuth } from './suite-detail';
import { atlasCenter } from './suite-atlas';
import { atlasWidth, polishMasks, polishUV } from './suite-polish';
import { rugZ, suites } from './suite-plan';

type Page = CanvasRenderingContext2D;

export function linenColors(id: ShipId) {
  const wool: Stock = [
    id === 'sky-gate' ? 0x924e33 : id === 'nadir' ? 0x843731 : 0x516b53,
    0.91,
    0,
    2,
    -3,
  ];
  const cotton: Stock = [id === 'corona' ? 0xe0d8bd : 0xe6e1d6, 0.842, 0, 2, -2];
  return { wool, cotton };
}

function ground(c: Page, stock: Stock) {
  c.fillStyle = '#' + stock[0].toString(16).padStart(6, '0');
  c.fillRect(0, 0, 768, 768);
}

function sprig(c: Page) {
  c.beginPath();
  c.moveTo(1, 23);
  c.bezierCurveTo(-18, 4, 15, -12, 4, -25);
  c.lineWidth = 1.25;
  c.strokeStyle = '#6d6442';
  c.stroke();
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    c.save();
    c.translate(4 * Math.sin(1.15 * i - 1), 17 - 7 * i);
    c.scale(side * (1 - 0.074 * i), 1 - 0.084 * i);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(2, -8, 9, -11, 16, -11);
    c.quadraticCurveTo(13, -1, 0, 0);
    c.fillStyle = i % 2 ? '#61746a' : '#6c7752';
    c.fill();
    c.beginPath();
    c.moveTo(1, -1);
    c.lineTo(13, -9);
    c.strokeStyle = '#d3be88';
    c.lineWidth = 0.82;
    c.stroke();
    c.restore();
  }
  c.fillStyle = '#ab5530';
  for (const [x, y] of [
    [6, -16],
    [12, -17],
    [-9, 7],
  ] as const) {
    c.beginPath();
    c.ellipse(x, y, 2.3, 3.3, 0.4, 0, Math.PI * 2);
    c.fill();
  }
}

function duvet(c: Page, id: ShipId) {
  ground(c, linenColors(id).cotton);
  c.save();
  c.beginPath();
  c.rect(19, 41, 730, 459);
  c.clip();
  c.globalAlpha = id === 'nadir' ? 0.32 : 0.58;
  if (id === 'nadir') {
    for (let x = 0; x < 770; x += 32) {
      c.fillStyle = '#35515f';
      c.fillRect(x, 0, 1.8, 512);
      c.fillRect(x + 4, 0, 0.74, 512);
    }
    c.fillStyle = '#984c37';
    for (let y = 0; y < 512; y += 84) c.fillRect(0, y, 768, 1.45);
  } else {
    c.scale(1, 2 / 3);
    for (let y = 0; y < 11; y++)
      for (let x = 0; x < 12; x++) {
        c.save();
        c.translate(17 + x * 69 + (y % 2 ? 34 : 0), 61 + y * 68);
        c.rotate((y % 2 ? -0.44 : 0.38) + 0.07 * Math.sin(1.5 * x + y));
        if (id === 'corona') sprig(c);
        else {
          for (let j = 0; j < 4; j++) {
            c.rotate(Math.PI / 2);
            c.beginPath();
            c.moveTo(0, 4);
            c.quadraticCurveTo(-12, 8, 0, 23);
            c.quadraticCurveTo(12, 8, 0, 4);
            c.strokeStyle = '#9e6d48';
            c.lineWidth = 1.28;
            c.stroke();
            c.fillStyle = '#345952';
            c.fillRect(-1.6, 8, 3.2, 7.8);
          }
        }
        c.restore();
      }
  }
  c.restore();
  c.strokeStyle = id === 'nadir' ? '#516575' : '#9a774e';
  for (const d of [9, 12, 17]) {
    c.lineWidth = d === 12 ? 1.5 : 0.74;
    c.strokeRect(d, d + 20, 768 - 2 * d, 512 - 2 * d - 20);
  }
}

function throwBlanket(c: Page, id: ShipId) {
  ground(c, linenColors(id).wool);
  for (let x = -16; x <= 780; x += 5)
    for (let y = 0; y < 256; y += 12) {
      c.fillStyle = x % 3 ? '#ffedbc25' : '#ffebc738';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 1.8, y);
      c.lineTo(x + 7, y + 6);
      c.lineTo(x + 2, y + 12);
      c.lineTo(x, y + 12);
      c.lineTo(x + 4.6, y + 6);
      c.fill();
    }
  for (const d of [7, 11, 18, 24, 27, 35, 39]) {
    c.fillStyle = d === 24 ? '#242f30b5' : '#e6d9abca';
    const w = d === 18 ? 4.3 : 1.28;
    c.fillRect(0, d, 768, w);
    c.fillRect(0, 256 - d - w, 768, w);
  }
}

function carpet(c: Page, id: ShipId) {
  ground(c, suites[id].rug);
  c.translate(384, 384);
  c.globalAlpha = 0.76;
  if (id === 'corona') {
    for (const [r, width] of [
      [378, 6],
      [366, 3],
      [351, 16],
      [328, 2],
      [318, 4],
      [303, 1],
      [81, 4],
      [65, 2],
    ] as const) {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.lineWidth = width;
      c.strokeStyle = r === 351 ? '#345b50' : '#956749';
      c.stroke();
    }
    for (let i = 0; i < 54; i++) {
      c.rotate(Math.PI / 27);
      c.save();
      c.translate(0, -350);
      c.fillStyle = '#d0b57d';
      c.rotate(Math.PI / 4);
      c.fillRect(-3, -3, 6, 6);
      c.restore();
    }
    c.globalAlpha = 0.48;
    for (let i = 0; i < 24; i++) {
      c.rotate(Math.PI / 12);
      c.save();
      c.translate(0, -279);
      c.rotate(i % 2 ? 0 : Math.PI);
      sprig(c);
      c.restore();
      c.beginPath();
      c.moveTo(0, -88);
      c.quadraticCurveTo(-32, -142, 0, -223);
      c.quadraticCurveTo(32, -142, 0, -88);
      c.strokeStyle = '#aa7e56';
      c.lineWidth = 1.85;
      c.stroke();
    }
  } else {
    const survey = id === 'nadir';
    c.strokeStyle = survey ? '#bd6044' : '#d8b886';
    for (const d of [373, 361, 353, 318, 310]) {
      c.lineWidth = d === 353 ? 6 : 2;
      const h = (384 - d) * 0.68;
      c.strokeRect(-d, -384 + h, 2 * d, 768 - 2 * h);
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 18; i++) {
        c.save();
        c.translate(-319 + 37.49 * i, side * 338);
        c.scale(1, 0.68);
        c.rotate(Math.PI / 4);
        c.strokeStyle = survey ? '#af9a80' : '#ceab72';
        c.lineWidth = 1.73;
        c.strokeRect(-9, -9, 18, 18);
        c.restore();
      }
    c.globalAlpha = 0.28;
    for (let j = -7; j <= 7; j++)
      for (let i = -4; i <= 4; i++) {
        c.save();
        c.translate(i * 62 + (j % 2) * 31, j * 42);
        c.scale(1, 0.68);
        c.rotate(Math.PI / 4);
        c.strokeStyle = survey ? '#7b9098' : '#739684';
        c.lineWidth = 1.68;
        c.strokeRect(-13, -13, 26, 26);
        c.restore();
      }
  }
}

function atlas(ctx: ShipContext) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = atlasWidth;
  canvas.height = 768;
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) return;
  polishMasks(c, ctx.id);
  c.beginPath();
  c.rect(0, 0, 1792, 768);
  c.clip();
  c.save();
  c.translate(1536, 0);
  c.save();
  if (ctx.id === 'corona') venation(c);
  else if (ctx.id === 'sky-gate') underBook(c);
  else azimuth(c);
  c.restore();
  c.translate(0, 512);
  infusion(c);
  c.restore();
  c.save();
  carpet(c, ctx.id);
  c.restore();
  c.translate(768, 0);
  duvet(c, ctx.id);
  c.translate(0, 512);
  throwBlanket(c, ctx.id);
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.flipY = false;
  map.name = 'Suite · woven carpet, printed cotton and twill';
  return map;
}

export function weave(ctx: ShipContext, stock: T.Node<'float'>) {
  const match = (layer: number) => stock.sub(layer).abs().smoothstep(0.02, 0.28).oneMinus();
  const rug = match(-4),
    wool = match(-3),
    cotton = match(-2);
  const length = ctx.id === 'corona' ? vec2(2.838) : vec2(2.44, 3.6);
  const carpetUV = positionLocal.xz.sub(vec2(0, rugZ)).div(length).add(0.5);
  const worn =
    ctx.id === 'sky-gate'
      ? mix(
          uv(),
          positionLocal.xz.sub(vec2(atlasCenter[0], atlasCenter[2])).div(0.694).add(0.5),
          match(-7),
        )
      : uv();
  const clothUV = mix(worn, carpetUV, rug);
  const pattern = atlas(ctx);
  if (!pattern) return { color: vec3(1), raw: uv(), marks: vec3(0) };
  const tea = match(-8);
  const detail = tea.add(match(-7));
  const fabric = mix(mix(vec2(768, 512), vec2(768, 256), wool), vec2(768), rug);
  const size = mix(fabric, vec2(256, tea.oneMinus().add(1).mul(256)), detail);
  const start = mix(vec2(rug.oneMinus().mul(768), wool.mul(512)), vec2(1536, tea.mul(512)), detail);
  const at = start.add(3).add(clothUV.clamp().mul(size.sub(6)));
  const stockColors = linenColors(ctx.id);
  const rgb = (color: Stock) => {
    const { r, g, b } = new T.Color(color[0]);
    return vec3(r, g, b);
  };
  const base = mix(
    mix(rgb(stockColors.cotton), rgb(stockColors.wool), wool),
    rgb(suites[ctx.id].rug),
    rug,
  );
  const mask = rug.add(cotton).add(wool).add(detail);
  const polish = polishUV(ctx.id);
  const texel = texture(pattern, mix(polish.at, at, mask).div(vec2(atlasWidth, 768))).rgb;
  const ink = texel.div(mix(base.max(0.008), vec3(1), detail));
  const marks = texel.sqrt().mul(polish.amount).mul(mask.oneMinus());
  const raw = mix(mix(uv(), uv().mul(vec2(16, 14)), cotton), uv().mul(vec2(8.5, 2.51)), wool);
  return { color: mix(vec3(1), ink, mask), raw, marks };
}
