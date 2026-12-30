import * as T from 'three/webgpu';
import { mix, positionLocal, texture, vec2, vec3 } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { proceduralBumpNormal, reflection } from '@/plugins/sdk/surface';
import { deckHalf, wall } from './bungee-bed';
import { soleWear } from './swing-bungee-wear';
import { bootContact } from './bungee-surfaces';
import type { ShipContext } from './spec';

const depth = -wall;
const pitch = depth / 8;
const mat = 1.104;
const side = deckHalf - 0.033;

function lane(ctx: ShipContext) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const scale = 160;
  const canvas = new OffscreenCanvas(2 * deckHalf * scale, Math.round(depth * scale));
  const p = canvas.getContext('2d');
  if (!p) return;
  const ivory = '#e3ded0';
  let seed = 139;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  p.scale(scale, scale);
  p.translate(deckHalf, 0);
  for (let i = 0; i < 8; i++) {
    const z = i * pitch;
    const tone = 0.43 + random() * 0.18;
    p.fillStyle = '#747f83';
    p.fillRect(-deckHalf, z, 2 * deckHalf, pitch);
    p.fillStyle = '#465967';
    p.fillRect(-mat, z, 2 * mat, pitch);
    p.fillStyle = 'rgba(20,31,38,' + tone * 0.32 + ')';
    p.fillRect(-mat, z, 2 * mat, pitch);
    for (const sign of [-1, 1]) {
      p.save();
      p.scale(sign, 1);
      const skirt = p.createLinearGradient(mat, 0, side, 0);
      skirt.addColorStop(0, '#364751');
      skirt.addColorStop(0.036, '#879199');
      skirt.addColorStop(0.45, i % 3 ? '#7e8a92' : '#838e97');
      skirt.addColorStop(0.58, '#74818a');
      skirt.addColorStop(1, '#3b505e');
      p.fillStyle = skirt;
      p.fillRect(mat, z, side - mat, pitch);
      p.fillStyle = '#2e404a';
      p.fillRect(2.277, z, 0.106, pitch);
      p.fillStyle = '#344c56';
      p.fillRect(1.279, z, 0.136, pitch);
      p.fillStyle = ivory;
      p.fillRect(1.316, z, 0.044, pitch);
      p.restore();
    }
    const seam = p.createLinearGradient(0, z, 0, z + pitch);
    seam.addColorStop(0, '#1a242f92');
    seam.addColorStop(0.074, '#17242b00');
    seam.addColorStop(0.86, '#16202800');
    seam.addColorStop(0.978, '#18263458');
    seam.addColorStop(1, '#1c262ca1');
    p.fillStyle = seam;
    p.fillRect(-side, z, 2 * side, pitch);
    for (let j = 0; j < 6; j++) {
      const u = z + 0.101 + j * 0.11;
      for (const s of [-1, 1]) {
        p.save();
        p.scale(s, 1);
        p.beginPath();
        p.moveTo(0.043, u);
        p.lineTo(0.772, u + 0.063);
        p.lineWidth = 0.026;
        p.strokeStyle = '#25394998';
        p.stroke();
        p.translate(0, 0.016);
        p.lineWidth = 0.008;
        p.strokeStyle = '#8e9ba357';
        p.stroke();
        p.restore();
      }
    }
  }
  for (const s of [-1, 1]) {
    p.save();
    p.scale(s, 1);
    p.fillStyle = '#293d48';
    p.fillRect(1.447, 0, 0.764, 0.435);
    p.fillStyle = ivory;
    for (let j = 0; j < 5; j++) p.fillRect(1.489 + j * 0.146, 0.182, 0.083, 0.217);
    p.restore();
  }
  for (let i = 0; i < 3; i++) {
    const y = 1.38 + i * 0.43;
    p.beginPath();
    p.moveTo(-0.435, y + 0.196);
    p.lineTo(0, y);
    p.lineTo(0.435, y + 0.196);
    p.strokeStyle = i === 0 ? '#edaa49' : ivory;
    p.lineWidth = 0.089;
    p.stroke();
  }
  for (let j = 0; j < 5200; j++) {
    const x = (random() > 0.5 ? 1 : -1) * (mat + random() * (side - mat));
    p.fillStyle = random() > 0.5 ? '#d3dadf21' : '#24333f29';
    p.fillRect(x, random() * depth, random() * 0.009 + 0.002, 0.022 + random() ** 3 * 0.279);
  }
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.name = 'Skybound · inlaid lane';
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 4;
  return map;
}

export function apron(ctx: ShipContext, fabric: T.DataTexture) {
  const parts: T.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const z = wall + pitch * (i + 0.5);
    for (const s of [-1, 0, 1]) {
      const width = s ? side - mat - 0.009 : 2 * mat - 0.012;
      const geometry = new RoundedBoxGeometry(width, 0.058, pitch - 0.01, 1, 0.008);
      geometry.translate((s * (mat + side)) / 2, -0.029, z);
      parts.push(geometry);
    }
  }
  const geometry = ctx.bag.track(mergeGeometries(parts));
  for (const part of parts) part.dispose();
  const material = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Skybound · tread and kick plates' }),
  );
  const x = positionLocal.x.abs();
  const run = positionLocal.z.sub(wall);
  const metal = x.smoothstep(mat - 0.01, mat + 0.01);
  const paint = lane(ctx);
  const tone = paint
    ? texture(paint, vec2(positionLocal.x.div(2 * deckHalf).add(0.5), run.div(depth))).rgb
    : mix(vec3(0.049, 0.081, 0.108), vec3(0.206, 0.263, 0.294), metal);
  const grit = texture(fabric, positionLocal.zx.div(vec2(0.908, 0.539)));
  const tooth = mix(mix(grit.r, grit.b, 0.27), grit.g, metal).sub(0.5);
  const aggregate = texture(fabric, positionLocal.zx.div(6.54)).a.sub(0.5);
  const { rub, load } = soleWear(ctx, 'lane').at(positionLocal.xz);
  const top = positionLocal.y.smoothstep(-0.007, -0.001);
  const polished = load.mul(top).mul(grit.a.mul(0.51).add(0.725));
  const residue = rub.mul(top).mul(grit.b.mul(0.56).add(0.68));
  const corner = vec2(x.sub(2.92), run).length().smoothstep(0.112, 0.56).mul(0.33).add(0.67);
  const edge = x.smoothstep(2.53, 2.916).mul(-0.31).add(1);
  const ao = bootContact().mul(corner).mul(edge);
  material.colorNode = tone
    .mul(
      tooth
        .mul(0.281)
        .add(aggregate.mul(0.128))
        .add(residue.mul(0.955))
        .add(residue.max(0).mul(1.35))
        .add(polished.mul(0.181))
        .add(1)
        .max(0.323),
    )
    .mul(ao);
  material.aoNode = ao;
  material.metalnessNode = metal.mul(0.43).add(0.034);
  material.roughnessNode = metal
    .mul(-0.264)
    .add(0.763)
    .add(tooth.mul(0.216))
    .sub(polished.mul(0.215))
    .sub(residue.mul(0.086));
  material.normalNode = proceduralBumpNormal(
    tooth.mul(polished.mul(-0.34).add(1)),
    metal.mul(-0.00078).add(0.00114),
  );
  material.emissiveNode = reflection(ctx.reflectSky, [0.071, 0.08, 0.099])
    .mul(metal.mul(0.127).add(0.029))
    .mul(ao);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Skybound · launch lane';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
