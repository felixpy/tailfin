import { positionLocal } from 'three/tsl';
import { type Paint, type Parts, gun, shadow, dark, zinc, rubber } from './room-parts';
import { disk, fixture, rounded, web } from './capsule-model-skin';
import { anodized, carbon, cast, hardChrome, guideLight } from './elevator-model-yard';

const skin: Paint = [0x969e9d, 0.437, 0.227];
const bezel: Paint = [0x626f76, 0.36, 0.608];
const station = 0.076;
const beam = 1.818;
const bay = 1.579;
const transom = 0.808;
const end = 2.354;
const throat = 1.264;

function captive(p: Parts, x: number, y: number, z: number) {
  disk(p, shadow, z - 0.002, 0.026, 0.004, 16, x, y);
  disk(p, hardChrome, z + 0.001, 0.018, 0.005, 16, x, y);
  disk(p, dark, z + 0.005, 0.008, 0.002, 6, x, y);
}

function outlet(p: Parts, reverse: number) {
  const ring = (a: number, b: number, r: number, z: number) =>
    rounded(a, b, r, (x, y) => [x, y, z], 4);
  let edge = ring(0.447, 0.678, 0.067, 0.019);
  const band = (material: Paint, a: number, b: number, r: number, z: number) => {
    const next = ring(a, b, r, z);
    p.add(material, web(edge, next));
    edge = next;
  };
  band(carbon, 0.447, 0.678, 0.067, 0.112);
  band(bezel, 0.439, 0.671, 0.06, 0.129);
  band(hardChrome, 0.426, 0.657, 0.053, 0.135);
  band(cast, 0.389, 0.607, 0.045, 0.135);
  band(gun, 0.372, 0.588, 0.044, 0.116);
  band(dark, 0.361, 0.566, 0.039, 0.053);
  band(rubber, 0.361, 0.566, 0.039, 0.018);
  p.box(shadow, [0, 0, 0.028], [0.779, 1.201, 0.019]);
  for (let j = -4; j <= 4; j++) {
    const blade = fixture(p, [0, j * 0.119, 0.081], -0.48 * reverse);
    blade.box(gun, [0, 0, 0], [0.741, 0.033, 0.082], 0.006);
    blade.box(bezel, [0, 0, 0.039], [0.738, 0.032, 0.011], 0.005);
  }
  p.box(carbon, [0, 0, 0.077], [0.034, 1.174, 0.098], 0.009);
  for (const sign of [-1, 1]) {
    for (const x of [-0.322, 0.322]) captive(p, x, sign * 0.632, 0.135);
  }
}

function lid(p: Parts, w: number, h: number) {
  p.box(rubber, [0, 0, 0.071], [w + 0.019, h + 0.019, 0.098], 0.026);
  p.box(skin, [0, 0, 0.116], [w, h, 0.029], 0.014);
  for (const s of [-1, 1])
    for (const d of [-1, 1]) captive(p, s * (w / 2 - 0.067), d * (h / 2 - 0.067), 0.131);
}

function access(p: Parts, s: number) {
  lid(p, 1.611, 1.415);
  const h = fixture(p, [0, 0, 0.13]);
  h.box(gun, [0, 0, 0], [1.256, 1.063, 0.042], 0.018);
  h.box(carbon, [0, 0, 0.023], [1.181, 0.988, 0.019], 0.009);
  h.box(bezel, [0, 0, 0.029], [1.137, 0.955, 0.021], 0.01);
  for (const sign of [-1, 1]) {
    h.box(dark, [0, sign * 0.44, 0.039], [0.879, 0.03, 0.011], 0.004);
    const latch = fixture(h, [sign * 0.483, 0, 0.04]);
    latch.box(rubber, [0, 0, 0.004], [0.091, 0.228, 0.019], 0.009);
    latch.box(anodized, [0, 0, 0.013], [0.054, 0.192, 0.018], 0.008);
    disk(latch, gun, 0.021, 0.016, 0.004, 12, 0, 0.058);
  }
  for (const x of [-0.279, 0, 0.279]) {
    h.box(cast, [x, 0, 0.043], [0.069, 0.736, 0.028], 0.013);
  }
  const lamp = fixture(p, [0.701 * s, 0, 0.129]);
  lamp.box(dark, [0, 0, 0.011], [0.109, 0.659, 0.039], 0.014);
  lamp.box(zinc, [0, 0, 0.031], [0.071, 0.511, 0.017], 0.008);
  lamp.box(guideLight, [0, 0, 0.039], [0.039, 0.436, 0.008], 0.004);
}

export function underbody(p: Parts) {
  const pan = fixture(p, [0, -0.19, station], Math.PI / 2);
  pan.box(carbon, [0, 0, -0.031], [3.849, 4.819, 0.119], 0.044);
  for (const x of [-beam, 0, beam]) {
    pan.box(cast, [x, 0, 0.056], [0.149, 4.827, 0.198], 0.022);
    pan.box(dark, [x, 0, 0.157], [0.065, 4.753, 0.017], 0.008);
  }
  for (const side of [-1, 1]) {
    const x = (side * beam) / 2;
    access(fixture(pan, [x, 0, 0]), side);
    for (const d of [-1, 1]) {
      for (const y of [d * transom, d * end]) {
        pan.box(gun, [x, y, 0.077], [1.693, 0.132, 0.148], 0.017);
        for (const sign of [-1, 1]) captive(pan, x + sign * 0.716, y, 0.152);
      }
      outlet(fixture(pan, [side * throat, d * bay, 0]), d);
      const cover = fixture(pan, [side * 0.442, d * bay, 0]);
      lid(cover, 0.687, 1.359);
      cover.box(cast, [0, 0, 0.128], [0.367, 0.135, 0.022], 0.009);
      cover.box(shadow, [0, 0, 0.142], [0.332, 0.094, 0.016], 0.008);
      cover.box(zinc, [0, d * 0.021, 0.151], [0.302, 0.041, 0.015], 0.006);
    }
  }
}

export function frameOcclusion() {
  const p = positionLocal;
  const x = p.x.abs();
  const z = p.z.sub(station).abs();
  const edge = x.min(x.sub(beam).abs()).min(z.sub(transom).abs()).min(z.sub(end).abs());
  const recess = p.y.negate().smoothstep(0.235, 0.334);
  const frame = edge.smoothstep(0.055, 0.184).mul(0.43).add(0.57);
  const internal = p.y
    .negate()
    .smoothstep(0.115, 0.199)
    .mul(x.smoothstep(1.82, 1.894).oneMinus())
    .mul(z.smoothstep(2.352, 2.421).oneMinus());
  const crest = p.y.negate().smoothstep(0.321, 0.341).oneMinus();
  const occluded = frame.mul(recess.mul(0.83).add(0.17));
  return occluded.oneMinus().mul(internal).mul(crest).oneMinus();
}
