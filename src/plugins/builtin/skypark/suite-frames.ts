import * as T from 'three/webgpu';
import {
  float,
  mix,
  modelViewMatrix,
  normalLocal,
  positionLocal,
  positionViewDirection,
  reflect,
  texture,
  uv,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import { reflectedRoom, roomVisibility } from './suite-field';
import type { ShipContext } from './spec';
import { type Suite, suites } from './suite-plan';
import {
  type Pt,
  type Stock,
  Joinery,
  ebony,
  charcoal,
  flax,
  ink,
  warm,
  iron,
  brass,
} from './suite-kit';
import { sight } from './suite-fieldcase';
import { ephemeris, printRoom, printPhoto } from './suite-prints';
import { chartDrawers } from './suite-survey';
import { shelfVolumes } from './suite-berth';
import { bindery, stamp } from './suite-charts';
import { spread } from './suite-atlas';
import { bagAngle, plate } from './suite-luggage';
import { editions } from './suite-library';
import { promenadeDay } from './promenade-envelope-finish';

export function frames(k: Joinery, s: Suite) {
  const { trim } = s;
  const lip: Stock = s.id === 'nadir' ? iron : ebony;
  k.block(lip, [-3.28, 1.498, 0.142], [0.121, 0.797, 1.732], 0.021);
  k.block(trim, [-3.209, 1.498, 0.142], [0.029, 0.763, 1.698], 0.007);
  k.block(flax, [-3.193, 1.498, 0.142], [0.01, 0.733, 1.668], 0.004);
  k.block(charcoal, [-3.181, 1.498, 0.142], [0.018, 0.666, 1.573], 0.006);
  k.block(lip, [3.141, 1.372, 0.446], [0.069, 0.553, 1.243], 0.02);
  k.block(trim, [3.105, 1.372, 0.446], [0.021, 0.531, 1.221], 0.005);
  k.block(ink, [3.09, 1.372, 0.446], [0.024, 0.509, 1.2], 0.01);
  k.block(trim, [0, 2.711, 2.794], [0.48, 0.252, 0.041], 0.013);
  k.block(ink, [0, 2.711, 2.772], [0.451, 0.238, 0.021], 0.009);
  k.block(ebony, [0, 2.882, 2.789], [0.244, 0.063, 0.104], 0.015);
  k.block(warm, [0, 2.85, 2.761], [0.218, 0.011, 0.034], 0.004);
  for (const side of [-1, 1]) k.disc(brass, [0.211 * side, 2.711, 2.759], 0.014, 0.01, false);
}

const H = 1024;
export function prints(ctx: ShipContext, room: T.Group) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  const library = ctx.id === 'sky-gate';
  const W = library ? 2048 : 1536;
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) return;
  const { lighting } = ctx;
  let el = Math.round(lighting.sunElevation),
    az = Math.round(lighting.sunAzimuth);
  printRoom(c, suites[ctx.id], el, az);
  const page = ctx.bag.track(new T.CanvasTexture(canvas));
  page.colorSpace = T.SRGBColorSpace;
  page.anisotropy = 4;
  if (ctx.id !== 'nadir') {
    const abort = new AbortController();
    ctx.bag.add(() => abort.abort());
    const path = ctx.id === 'corona' ? 'oceania/aitutaki-lagoon' : 'north-america/horseshoe-bend';
    async function mountPrint(pageContext: CanvasRenderingContext2D) {
      const photo = await fetch(import.meta.env.BASE_URL + 'assets/atlas/' + path + '.webp', {
        signal: abort.signal,
      });
      if (!photo.ok || ctx.bag.isDisposed) return;
      const image = await createImageBitmap(await photo.blob());
      try {
        if (ctx.bag.isDisposed) return;
        printPhoto(pageContext, image);
        page.needsUpdate = true;
      } finally {
        image.close();
      }
    }
    void mountPrint(c).catch(() => undefined);
  }
  const k = new Joinery();
  function frame(
    at: Pt,
    w: number,
    h: number,
    angle: number,
    x: number,
    y: number,
    pw: number,
    ph: number,
    pitch = 0,
  ) {
    const plane = new T.PlaneGeometry(w, h)
      .rotateY(angle)
      .rotateX(pitch)
      .translate(...at);
    k.add(flax, plane, [(x + 2) / W, 1 - (y + ph - 2) / H, (pw - 4) / W, (ph - 4) / H]);
  }
  frame([-3.17, 1.498, 0.142], 1.547, 0.643, Math.PI / 2, 0, 0, 1536, 640);
  frame([3.076, 1.372, 0.446], 1.164, 0.486, -Math.PI / 2, 0, 646, 900, 376);
  frame([0, 2.711, 2.759], 0.436, 0.222, Math.PI, 944, 646, 550, 280);
  frame(plate(ctx.id), 0.117, 0.059, -Math.PI / 2 + bagAngle(ctx.id), 944, 646, 550, 280);
  for (const { i, h, w, z, face } of shelfVolumes()) {
    const x = 924 + 54 * i;
    stamp(c, i, x, 981);
    frame([face + 0.0008, 2.065 + h * 0.56, z], w * 0.789, 0.042, Math.PI / 2, x, 981, 54, 41);
  }
  if (ctx.id === 'nadir') {
    sight(k, W, H);
    c.save();
    c.textAlign = 'center';
    c.font = 'bold 14px Georgia, serif';
    for (const [i, label] of chartDrawers.labels.entries()) {
      const x = 924 + 99 * i,
        y = 933;
      c.fillStyle = '#ded0aa';
      c.fillRect(x, y, 99, 42);
      c.fillStyle = '#41251a';
      c.fillText(label, x + 49.5, y + 26, 87);
      frame(
        [-2.8287, chartDrawers.first + i * chartDrawers.pitch, chartDrawers.z],
        0.117,
        0.03,
        Math.PI / 2,
        x,
        y,
        99,
        42,
      );
    }
    c.restore();
  }
  if (library) {
    bindery(c);
    for (const { face, y, h, seed, across, w, lean } of editions()) {
      if (seed % 4 === 0) continue;
      const title = (seed * 7 + Math.floor(seed / 6)) % 24;
      frame(
        [face + 0.00266, y(h * 0.627), across(h * 0.627)],
        w * 0.796,
        0.054,
        Math.PI / 2,
        1544 + 82 * (title % 6),
        756 + 64 * Math.floor(title / 6),
        82,
        64,
        lean,
      );
    }
    k.add(flax, spread(), [1544 / W, 1 - 740 / H, 496 / W, 732 / H]);
  }
  const mat = ctx.bag.track(new T.MeshStandardNodeMaterial({ roughness: 0.58 }));
  const dye = texture(page, uv()).rgb;
  const dial = uv().y.lessThan(0.37).and(uv().x.lessThan(0.591));
  const normal = varying(normalLocal).normalize();
  const field = roomVisibility(ctx, normal);
  const day = promenadeDay(ctx);
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.normalize();
  const ray = reflect(eye.negate(), normal);
  const roomLight = reflectedRoom(field.room, ray, float(0.33), day);
  const rim = normal.dot(eye).abs().clamp().oneMinus();
  const reflectance = rim.pow(4).mul(0.181).add(0.053);
  const glass = roomLight.mul(
    library ? uv().x.greaterThan(0.75).select(0.006, reflectance) : reflectance,
  );
  const p = positionLocal;
  const drop = p.y.negate().add(1.955).max(0);
  const head = p.x.abs().smoothstep(2.784, 3);
  const desk = p.z.add(0.451).pow2().add(p.y.sub(1.303).pow2()).add(0.093);
  const spill = desk.reciprocal().mul(0.094).mul(p.x.smoothstep(2.346, 3.019));
  const beam = mix(0.465, drop.mul(1.254).add(0.345).reciprocal().mul(0.487), head);
  const lit = vec3(1, 0.702, 0.427)
    .mul(beam.add(spill).mul(field.visible.mul(0.457).add(0.543)).add(field.bounce))
    .add(vec3(0.62, 0.787, 1).mul(field.exposure).mul(day).mul(0.66))
    .mul(field.ao);
  mat.colorNode = dye.mul(0.812);
  mat.aoNode = field.ao.mul(field.exposure.mul(0.42).add(0.057));
  mat.emissiveNode = dye.mul(ctx.id === 'nadir' ? dial.select(vec3(1.06), lit) : lit).add(glass);
  const group = new T.Group();
  k.bake(ctx, group, mat, 'Suite · prints and cabin plate');
  if (ctx.id === 'nadir')
    group.children[0]!.onBeforeRender = () => {
      if (Math.round(lighting.sunElevation) === el && Math.round(lighting.sunAzimuth) === az)
        return;
      el = Math.round(lighting.sunElevation);
      az = Math.round(lighting.sunAzimuth);
      c.save();
      c.translate(0, 646);
      ephemeris(c, el, az);
      c.restore();
      page.needsUpdate = true;
    };
  room.add(group);
}
