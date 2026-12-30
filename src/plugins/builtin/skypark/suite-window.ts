import * as T from 'three/webgpu';
import { mix, positionLocal, select, vec2, vec3 } from 'three/tsl';
import { reflection } from '@/plugins/sdk/surface';
import { scopeGlass } from './suite-lenses';
import { readingLenses } from './suite-spectacles';
import { roomProbe, reflectedRoom } from './suite-field';
import { promenadeDay } from './promenade-envelope-finish';
import { type GlassLight, pressureGlass } from '@/plugins/sdk/pressure-glass';
import type { ShipContext, ShipId } from './spec';
import { floorLamp, readingLamps, windowZ as z, wrist, type Suite } from './suite-plan';
import {
  Joinery,
  type Stock,
  panel,
  ebony,
  enamel,
  iron,
  opal,
  charcoal,
  garnet,
  warm,
  tint,
  steel,
} from './suite-kit';

const seal = -0.043;

function dimensions(id: ShipId, offset: number) {
  if (id === 'sky-gate')
    return { id, r: 0.89 + offset, rise: 2.045, half: 1.85, bottom: 0.3 - offset };
  if (id === 'corona')
    return { id, w: 2.91 + offset, h: 1.88 + offset, rise: 1.18, bottom: 0.43 - offset };
  return {
    id,
    w: 3 + offset,
    a: 2.49 + offset * 0.61,
    h: 2.94 + offset,
    topBevel: 0.566,
    foot: 0.502 - offset * 0.41,
    bottom: 0.152 - offset,
  };
}

export function openingDistance(id: ShipId, point: T.Node<'vec2'>) {
  const d = dimensions(id, seal);
  const x = point.x.abs();
  const low = point.y.sub(d.bottom);
  if (d.id === 'sky-gate') {
    const corner = vec2(x.sub(d.half), point.y.sub(d.rise)).max(0);
    return low.min(corner.length().negate().add(d.r));
  }
  if (d.id === 'corona') {
    const arch = vec2(x.div(d.w), point.y.sub(d.rise).max(0).div(d.h));
    return low.min(arch.length().oneMinus().mul(d.h));
  }
  const high = point.y.negate().add(d.h);
  const cut = (rise: number, gap: T.Node<'float'>) =>
    x
      .negate()
      .add(d.a)
      .mul(rise)
      .add(gap.mul(d.w - d.a))
      .div(Math.hypot(rise, d.w - d.a));
  return low
    .min(high)
    .min(x.negate().add(d.w))
    .min(cut(d.topBevel, high))
    .min(cut(d.foot - d.bottom, low));
}

function outline(id: ShipId, offset: number) {
  const shape = new T.Shape();
  const d = dimensions(id, offset);
  const { bottom } = d;
  if (d.id === 'sky-gate') {
    const { r, rise, half } = d;
    shape.moveTo(-half - r, bottom);
    shape.lineTo(-half - r, rise);
    shape.absarc(-half, rise, r, Math.PI, Math.PI / 2, true);
    shape.lineTo(half, rise + r);
    shape.absarc(half, rise, r, Math.PI / 2, 0, true);
    shape.lineTo(half + r, bottom);
  } else if (d.id === 'corona') {
    const { w, h, rise } = d;
    shape.moveTo(-w, bottom);
    shape.lineTo(-w, rise);
    shape.absellipse(0, rise, w, h, Math.PI, 0, true, 0);
    shape.lineTo(w, bottom);
  } else {
    const { w, a, h, topBevel, foot } = d;
    shape.moveTo(-a, bottom);
    shape.lineTo(-w, foot);
    shape.lineTo(-w, h - topBevel);
    shape.lineTo(-a, h);
    shape.lineTo(a, h);
    shape.lineTo(w, h - topBevel);
    shape.lineTo(w, foot);
    shape.lineTo(a, bottom);
  }
  shape.closePath();
  return shape;
}

function pressureRim(k: Joinery, suite: Suite) {
  const { id, trim, wood, walls } = suite;
  const face = new T.Shape();
  face.moveTo(-3.41, -0.03);
  face.lineTo(-3.41, 3.4);
  face.lineTo(3.41, 3.4);
  face.lineTo(3.41, -0.03);
  face.closePath();
  face.holes.push(outline(id, 0.095));
  panel(walls, k, face, 0.15, z - 0.131);
  function band(stock: Stock, a: number, b: number, depth: number, offset: number) {
    const rim = outline(id, b);
    rim.holes.push(outline(id, a));
    panel(stock, k, rim, depth, z + offset, Math.min((b - a) * 0.19, 0.007));
  }
  const coat = id === 'nadir' ? garnet : id === 'corona' ? enamel : wood;
  band(iron, -0.031, 0.086, 0.126, -0.08);
  band(coat, 0.009, 0.139, 0.1, 0.048);
  band(trim, 0.117, 0.137, 0.023, 0.148);
  band(trim, 0.005, 0.025, 0.032, 0.142);
  band(charcoal, seal, 0.002, 0.058, 0.001);
  band(tint(trim, 0.69), -0.032, 0.005, 0.018, 0.068);
  if (id === 'sky-gate') {
    band(wood, 0.15, 0.241, 0.037, 0.021);
    band(trim, 0.199, 0.209, 0.015, 0.064);
  }
}

function library(k: Joinery, { trim, wood }: Suite) {
  for (const s of [-1, 1]) {
    for (const x of [1.81, 2.02]) {
      k.block(wood, [s * x, 1.609, z + 0.012], [0.051, 2.643, 0.081], 0.011);
      k.block(trim, [s * x, 1.609, z + 0.061], [0.018, 2.626, 0.016], 0.003);
      for (const y of [0.46, 2.322])
        k.block(trim, [s * x, y, z + 0.027], [0.077, 0.078, 0.098], 0.009);
    }
    for (const y of [0.47, 0.56, 2.321, 2.367])
      k.block(trim, [s * 2.277, y, z + 0.037], [0.922, 0.022, 0.032], 0.004);
    for (let i = 0; i < 5; i++) {
      const a = ((i + 1) * Math.PI) / 12;
      k.pin(
        trim,
        [s * 2.037, 2.39, z + 0.034],
        [s * (2.037 + 0.635 * Math.cos(a)), 2.39 + 0.49 * Math.sin(a), z + 0.034],
        0.009,
        9,
      );
    }
  }
  for (const y of [0.621, 0.666]) k.block(trim, [0, y, z + 0.006], [3.586, 0.014, 0.021], 0.003);
  k.block(wood, [0, 0.22, z + 0.16], [5.83, 0.086, 0.362], 0.028);
  k.block(trim, [0, 0.206, z + 0.342], [5.77, 0.031, 0.012], 0.004);
}

function sunroom(k: Joinery, { trim, wood }: Suite) {
  const arc = (paint: Stock, rx: number, ry: number, r: number) => {
    const lip = new T.EllipseCurve(0, 1.18, rx, ry, 0, Math.PI);
    k.curve(
      paint,
      lip.getPoints(60).map((p) => [p.x, p.y, z + 0.055]),
      r,
    );
  };
  arc(trim, 2.71, 1.66, 0.019);
  arc(trim, 2.67, 1.61, 0.009);
  for (let i = 1; i < 30; i++) {
    const a = (Math.PI * i) / 30;
    const at = (u: number, v: number) =>
      [u * Math.cos(a), 1.18 + v * Math.sin(a), z + 0.055] as const;
    k.pin(trim, at(2.704, 1.655), at(2.91, 1.88), i % 5 === 0 ? 0.02 : 0.01);
  }
  for (const s of [-1, 1]) {
    for (const [x, h] of [
      [2.355, 2.28],
      [2.701, 1.871],
    ] as const) {
      k.block(enamel, [s * x, 0.41 + (h - 0.41) / 2, z + 0.013], [0.052, h - 0.41, 0.076], 0.015);
      k.block(trim, [s * x, 0.41 + (h - 0.41) / 2, z + 0.057], [0.021, h - 0.41, 0.021], 0.006);
    }
  }
  k.block(wood, [0, 0.332, z + 0.106], [6.21, 0.079, 0.26], 0.022);
  k.block(trim, [0, 0.293, z + 0.198], [6.18, 0.043, 0.065], 0.01);
}

function observatory(k: Joinery, { trim }: Suite) {
  for (const s of [-1, 1]) {
    for (const [x, t] of [
      [1.992, 0.18],
      [2.157, 0.09],
    ] as const) {
      const foot = [s * (x + 0.272), 0.127, z + 0.039] as const;
      const head = [s * (x - 0.193), 2.975, z + 0.039] as const;
      k.pin(iron, foot, head, t * 0.46, 8);
      k.pin(
        trim,
        [foot[0], foot[1], z + t * 0.46 + 0.038],
        [head[0], head[1], z + t * 0.46 + 0.038],
        0.013,
      );
      for (let i = 0; i < 3; i++) {
        const p = (i + 1) / 4;
        k.block(
          steel,
          [foot[0] * (1 - p) + head[0] * p, 0.127 + 2.848 * p, z + 0.049],
          [t, 0.046, t],
          0.006,
        );
      }
    }
    k.block(garnet, [s * 3.27, 1.609, z + 0.046], [0.211, 3.297, 0.228], 0.028);
    for (let i = 0; i < 17; i++)
      k.block(
        i === 0 || i === 16 ? opal : iron,
        [s * 3.27, 0.46 + 0.143 * i, z + 0.168],
        [0.138, 0.04, 0.03],
        i === 0 || i === 16 ? 0.008 : 0,
      );
    k.pin(trim, [s * 2.3, 0.81, z + 0.233], [s * 2.954, 0.81, z + 0.233], 0.026);
    for (const x of [2.36, 2.91])
      k.pin(iron, [s * x, 0.81, z + 0.004], [s * x, 0.81, z + 0.233], 0.031);
  }
  k.block(iron, [0, 3.159, z + 0.165], [4.911, 0.188, 0.371], 0.034);
  k.block(warm, [0, 3.109, z + 0.355], [4.32, 0.031, 0.012], 0.005);
  k.block(iron, [0, 0.035, z + 0.139], [4.963, 0.07, 0.278], 0.009);
  for (let i = -5; i <= 5; i++)
    k.block(i === 0 ? garnet : trim, [i * 0.351, 0.071, z + 0.216], [0.199, 0.003, 0.085]);
}

function shades(k: Joinery, { id, trim, wood }: Suite) {
  const summer = id === 'corona';
  const base = summer ? 0.293 : 0.177;
  const front = summer ? 0.184 : 0.269;
  k.block(wood, [0, base / 2, z + front / 2], [6.58, base, front], 0.008);
  k.block(ebony, [0, 0.021, z + front], [6.56, 0.042, 0.024], 0.004);
  k.block(charcoal, [0, base - 0.062, z + front], [3.642, 0.074, 0.009], 0.004);
  for (let i = 0; i < 4; i++)
    k.block(trim, [0, base - 0.09 + i * 0.018, z + front + 0.007], [3.63, 0.004, 0.012]);
  k.block(wood, [0, 3.064, z + 0.151], [5.55, 0.073, 0.294], 0.011);
  k.block(iron, [0, 3.026, z + 0.237], [5.424, 0.024, 0.11], 0.004);
  k.block(trim, [0, 3.042, z + 0.298], [5.51, 0.009, 0.009], 0.003);

  const fabric: Stock = [summer ? 0xd8c599 : 0x826450, 0.84, 0, 2];
  const folds = 14,
    columns = folds * 6,
    rows = 13;
  for (const side of [-1, 1]) {
    const lining = new T.PlaneGeometry(1, 1, columns, rows);
    const p = lining.getAttribute('position'),
      uv = lining.getAttribute('uv');
    const thread = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const u = side > 0 ? uv.getX(i) : 1 - uv.getX(i);
      const t = 1 - uv.getY(i);
      const gather = T.MathUtils.smoothstep(t, 0, 0.59);
      const outer = T.MathUtils.smoothstep(t, 0.09, 0.49);
      const hem = T.MathUtils.smoothstep(t, 0.58, 1);
      const start = 2.271 + gather * 0.614 - hem * 0.061;
      const end = 2.657 + outer * 0.416 + hem * 0.115;
      const phase = u * folds * Math.PI * 2;
      const wave = Math.cos(phase + 0.33 * t * Math.sin(phase * 0.15 + side));
      const y = 3.025 - t * (2.925 - base) + hem * 0.005 * Math.sin(phase * 0.33);
      p.setXYZ(i, side * (start + u * (end - start)), y, z + 0.237 + wave * 0.049);
      uv.setXY(i, u * 13, 4.5 * y);
      thread[i] = (0.8 + 0.21 * wave) * (i % (columns + 1) === 0 ? 0.71 : 1);
    }
    lining.setAttribute('thread', new T.Float32BufferAttribute(thread, 1));
    lining.computeVertexNormals();
    k.add(fabric, lining);
  }
}

export function suiteWindow(k: Joinery, suite: Suite) {
  pressureRim(k, suite);
  if (suite.id === 'sky-gate') library(k, suite);
  if (suite.id === 'corona') sunroom(k, suite);
  if (suite.id === 'nadir') observatory(k, suite);
  else shades(k, suite);
}

export function glazing(ctx: ShipContext, room: T.Group) {
  const p = positionLocal;
  const port = openingDistance(ctx.id, p.xy);
  const well = p.x.abs().negate().add(1.1655).min(p.z.add(2.061).abs().negate().add(0.7275));
  const lights: GlassLight[] = [
    {
      center: wrist,
      u: [0.131, 0, 0],
      v: [0, 0.044, 0],
      color: ctx.id === 'nadir' ? [0.26, 0.18, 0.13] : [3.2, 1.683, 0.564],
    },
  ];
  for (const center of readingLamps)
    lights.push({
      center,
      u: [0.034, 0, 0],
      v: [0, 0.0185, -0.0285],
      color: [3.2, 1.683, 0.564],
    });
  if (ctx.id === 'sky-gate')
    lights.push({
      center: floorLamp,
      u: [0.282, 0, 0],
      v: [0, 0.196, 0],
      color: [1.83, 1.08, 0.53],
      emission: (uv) =>
        vec3(uv.x.sub(0.5).abs().mul(2).add(uv.y.mul(0.33)).smoothstep(0.94, 1).oneMinus()),
    });
  const { room: probe, ready } = roomProbe(ctx);
  const day = promenadeDay(ctx);
  const glass = pressureGlass(ctx, {
    name: 'Suite · laminated glazing',
    thickness: 0.034,
    reflection: (ray, _at, blur) =>
      mix(
        vec3(0.068, 0.059, 0.049),
        reflectedRoom(probe, ray, blur.mul(19).add(0.062), day, 0.24),
        ready,
      ),
    edge: ctx.id === 'nadir' ? select(p.y.lessThan(0), well, port) : port,
    room: { min: [-3.4, -0.025, z - 0.06], max: [3.4, 3.36, 3.12] },
    lights,
  });
  const pane = new T.Mesh(
    ctx.bag.track(new T.ShapeGeometry(outline(ctx.id, -0.017), 32).translate(0, 0, z)),
    glass,
  );
  pane.name = 'Suite · observation port';
  room.add(pane);
  if (ctx.id === 'sky-gate') {
    const lenses = new Joinery();
    readingLenses(lenses);
    const crown = pressureGlass(ctx, {
      name: 'Suite · spectacle crowns',
      thickness: 0.0032,
      exterior: false,
      lights,
      reflection: (ray, at, blur) => {
        const distance = at.z.sub(z).div(ray.z.negate().max(0.001));
        const hit = at.xy.add(ray.xy.mul(distance));
        const opening = openingDistance(ctx.id, hit)
          .smoothstep(-0.032, 0.012)
          .mul(ray.z.negate().smoothstep(0.01, 0.09))
          .mul(hit.x.abs().sub(2.355).abs().smoothstep(0.008, 0.051));
        const view = reflection(ctx.reflectSky, [1, 1, 1]).mul(vec3(0.92, 1.085, 1.25));
        const sky = view.add(vec3(0.241, 0.471, 0.527).mul(day));
        const roomLight = reflectedRoom(probe, ray, blur.mul(18), day);
        return mix(roomLight, sky, opening);
      },
    });
    lenses.bake(ctx, room, crown, 'Suite · reading lenses');
  }
  if (ctx.id === 'nadir') {
    scopeGlass(ctx, room);
    const floor = new T.Mesh(
      ctx.bag.track(
        new T.PlaneGeometry(2.42, 1.58).rotateX(-Math.PI / 2).translate(0, -0.006, -2.06),
      ),
      glass,
    );
    floor.name = 'Suite · survey glass';
    room.add(floor);
  }
}
