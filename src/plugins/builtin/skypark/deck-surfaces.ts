import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  float,
  normalWorld,
  normalMap,
  positionLocal,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { reflection } from '@/plugins/sdk/surface';
import { underwaterMetal } from '@/plugins/sdk/pool/underwater-metal';
import { surfaceStock } from './deck-coatings';
import { deckTraffic } from './deck-traffic';
import type { ShipContext, ShipId } from './spec';

type Painter = OffscreenCanvasRenderingContext2D;

function artwork({ bag }: ShipContext, width: number, height: number, draw: (p: Painter) => void) {
  if (typeof OffscreenCanvas === 'undefined') return null;
  const canvas = new OffscreenCanvas(width, height);
  const p = canvas.getContext('2d');
  if (!p) return null;
  draw(p);
  const map = bag.track(new THREE.CanvasTexture(canvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function tread() {
  const size = 256;
  const pixel = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  let seed = 1701;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = (x % 16) - 7.5;
      const b = (y % 16) - 7.5;
      const tilt = (x ^ y) & 16 ? -1 : 1;
      const h = Math.abs(a + tilt * b) * 0.707 - 4.7;
      const gap = (a - tilt * b) * 0.707;
      const d = Math.sqrt(gap * gap + Math.max(h, 0) ** 2);
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const grain = seed / 4294967296 - 0.5;
      const lift = THREE.MathUtils.smoothstep(2.75 - d, 0, 2);
      const i = y * size + x;
      height[i] = lift * 0.67 + grain * 0.11;
      pixel[i * 4 + 3] = 81 + lift * 140 + grain * 55;
    }
  }
  const value = (x: number, y: number) => height[(y & 255) * size + (x & 255)]!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dx = (value(x - 1, y) - value(x + 1, y)) * 0.5;
      const dy = (value(x, y - 1) - value(x, y + 1)) * 0.5;
      const scale = 127 / Math.sqrt(dx * dx + dy * dy + 1);
      pixel[i] = 128 + scale * dx;
      pixel[i + 1] = 128 + scale * dy;
      pixel[i + 2] = 128 + scale;
    }
  }
  const map = new THREE.DataTexture(pixel, size, size);
  map.repeat.set(10, 20);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

const amber = '#f6a735';
const ivory = '#f4f0dc';

function accessPanels(p: Painter) {
  for (const y of [1.8, 6.6]) {
    for (const sign of [-1, 1]) {
      p.save();
      p.translate(1.791 * sign, y);
      p.fillStyle = '#182631';
      p.fillRect(-0.473, -0.492, 0.946, 0.984);
      p.fillStyle = '#758490';
      p.fillRect(-0.403, -0.426, 0.806, 0.852);
      p.fillStyle = '#31404b';
      p.fillRect(-0.376, -0.367, 0.752, 0.148);
      p.fillStyle = amber;
      for (const edge of [-1, 1]) {
        p.fillRect(edge * 0.334 - 0.015, -0.349, 0.03, 0.112);
      }
      p.scale(1 / 128, 1 / 128);
      p.textAlign = 'center';
      p.font = 'bold 15px Arial, sans-serif';
      p.fillStyle = ivory;
      p.fillText('NO STEP', 0, -32, 72);
      p.restore();
    }
  }
}

function threshold(p: Painter, code: string) {
  p.save();
  p.fillStyle = '#37424a';
  p.fillRect(-1.945, 0.507, 0.35, 0.279);
  p.save();
  p.scale(1 / 128, 1 / 128);
  p.textAlign = 'center';
  p.fillStyle = ivory;
  p.font = 'bold 32px Arial, sans-serif';
  p.fillText(code, -226, 94, 37);
  p.restore();
  p.translate(1.78, 0.495);
  p.scale(0.415, 0.46);
  p.beginPath();
  p.moveTo(0, 0);
  p.lineTo(0.322, 0.314);
  p.lineTo(0.322, 0.447);
  p.lineTo(0.069, 0.227);
  p.lineTo(0.069, 0.67);
  p.lineTo(-0.069, 0.67);
  p.lineTo(-0.069, 0.227);
  p.lineTo(-0.322, 0.447);
  p.lineTo(-0.322, 0.314);
  p.closePath();
  p.strokeStyle = '#27343e';
  p.lineWidth = 0.046;
  p.stroke();
  p.fillStyle = ivory;
  p.fill();
  p.restore();

  p.fillStyle = '#272f37';
  p.fillRect(-0.876, 0.181, 1.752, 0.934);
  p.fillStyle = '#616d71';
  p.fillRect(-0.867, 0.19, 1.734, 0.916);
  p.fillStyle = '#6d777b';
  p.fillRect(-0.849, 0.2, 1.698, 0.885);
  for (let i = 0; i < 12; i++) {
    p.fillStyle = '#29384577';
    p.fillRect(-0.794, 0.238 + 0.069 * i, 1.588, 0.026);
    p.fillStyle = '#97adb657';
    p.fillRect(-0.794, 0.264 + 0.069 * i, 1.588, 0.009);
  }
  for (const s of [-1, 1]) {
    p.save();
    p.scale(s, 1);
    for (let i = 0; i < 3; i++) {
      p.fillStyle = i === 0 ? amber : '#bfc9c7';
      p.fillRect(0.578, 0.376 + i * 0.09, i === 0 ? 0.216 : 0.11, 0.034);
    }
    p.restore();
  }
}

function markings(p: Painter, id: ShipId, index: number) {
  p.scale(128, 128);
  p.translate(3, 0);
  p.fillStyle = '#202b33';
  p.fillRect(-3, 0, 6, 12);
  for (let i = 0; i < 10; i++) {
    const y = i * 1.2;
    for (const side of [-1, 1]) {
      p.save();
      p.scale(side, 1);
      const alloy = p.createLinearGradient(1.18, 0, 2.91, 0);
      alloy.addColorStop(0, '#4d5a63');
      alloy.addColorStop(0.055, '#a3acb1');
      alloy.addColorStop(0.72, i % 3 ? '#88949e' : '#808d98');
      alloy.addColorStop(1, '#36414b');
      p.fillStyle = alloy;
      p.fillRect(1.21, y + 0.008, 1.77, 1.186);
      p.fillStyle = '#cacfca';
      p.fillRect(1.24, y + 0.008, 1.46, 0.009);
      p.fillStyle = '#384550';
      p.fillRect(2.43, y + 0.008, 0.084, 1.186);
      for (let k = 0; k < 12; k++) {
        p.fillStyle = '#18232b';
        p.fillRect(2.441, y + k * 0.1 + 0.035, 0.061, 0.03);
      }
      p.restore();
    }
    p.fillStyle = i % 3 ? '#68747c' : '#606e78';
    p.fillRect(-1.126, y + 0.009, 2.252, 1.182);
    p.fillStyle = '#747f86';
    p.fillRect(-1.12, y + 0.009, 2.24, 0.009);
    if (i === 0 || i > 8) continue;
    for (const side of [-1, 1]) {
      p.save();
      p.scale(side, 1);
      for (let j = 0; j < 7; j++) {
        const station = y + 0.176 + 0.131 * j;
        p.fillStyle = '#394752';
        p.fillRect(0.032, station, 0.79, 0.044);
        p.fillStyle = '#84929a';
        p.fillRect(0.032, station + 0.044, 0.79, 0.008);
      }
      for (let j = 0; j < 6; j++) {
        p.fillStyle = j === 0 ? amber : '#adb7b9';
        p.fillRect(j === 0 ? 0.861 : 0.915, y + j * 0.2 + 0.048, j === 0 ? 0.116 : 0.064, 0.018);
      }
      p.restore();
    }
  }

  accessPanels(p);
  for (const side of [-1, 1]) {
    p.save();
    p.scale(side, 1);
    p.fillStyle = ivory;
    p.fillRect(1.016, 0.23, 0.038, 10.3);
    p.fillRect(0.972, 0.23, 0.014, 10.3);
    p.fillRect(0.868, 0.23, 0.16, 0.059);
    p.restore();
  }
  threshold(p, String(index + 1).padStart(2, '0'));
  p.fillStyle = '#21272b';
  p.fillRect(-2.09, 0, 4.18, 0.166);
  p.fillStyle = amber;
  for (const side of [-1, 1]) {
    p.save();
    p.scale(side, 1);
    p.transform(1, 0, 0.81, 1, 0, 0);
    for (let j = 0; j < 7; j++) p.fillRect(0.04 + j * 0.29, 0.005, 0.145, 0.142);
    p.restore();
  }
  deckTraffic(p, id, index);
}

function bootOcclusion({ model }: ShipContext) {
  const inverse = new THREE.Matrix4();
  const pad = (foot: THREE.Object3D, y: number, length: number) => {
    const centre = new THREE.Vector3();
    const local = uniform(centre).onObjectUpdate(({ object }) => {
      if (!object) return centre.set(0, 2, 0);
      for (let part: THREE.Object3D | null = foot; part; part = part.parent)
        if (!part.visible) return centre.set(0, 2, 0);
      return centre
        .set(0, y, -0.107)
        .applyMatrix4(foot.matrixWorld)
        .applyMatrix4(inverse.copy(object.matrixWorld).invert());
    });
    const r = positionLocal.xz.sub(local.xz).div(vec2(0.081, length));
    const d = r.dot(r);
    const falloff = d.mul(-0.65).exp().mul(0.75).add(d.mul(-0.067).exp().mul(0.245));
    return falloff.mul(local.y.abs().smoothstep(0.03, 0.205).oneMinus());
  };
  const sole = (name: string) => {
    const foot = model.getNode(name);
    if (!foot) return float(0);
    return pad(foot, -0.031, 0.087).max(pad(foot, 0.113, 0.114));
  };
  return sole('AnkleL').max(sole('AnkleR')).oneMinus().toVar();
}

export function deckMaterial(ctx: ShipContext, index: number) {
  const paint = artwork(ctx, 768, 1536, (p) => markings(p, ctx.id, index));
  const surface = paint ? texture(paint) : undefined;
  const material = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Anti-slip aluminium',
      color: 0x6f7a82,
    }),
  );
  const grip = texture(ctx.bag.track(tread()));
  const x = positionLocal.x.abs();
  const z = positionLocal.z;
  const metalSheet = underwaterMetal(ctx, positionLocal.zx);
  const stock = surfaceStock(ctx);
  const scars = texture(stock, positionLocal.zx.div(vec2(1.01, 0.441)));
  const buff = texture(stock, positionLocal.xz.div(vec2(1.749, 3.617))).a.sub(0.5);
  const fleck = scars.a.sub(0.5).add(buff.mul(0.66));
  const metal = smoothstep(1.13, 1.23, x);
  const pad = positionLocal.xz.sub(vec2(0, -11.357)).abs().sub(vec2(0.848, 0.443));
  const rubber = pad.x.max(pad.y).smoothstep(-0.012, 0.01).oneMinus();
  const contact = bootOcclusion(ctx);
  const rail = positionLocal.z.add(10.88).min(0).mul(0.9).add(2.777);
  const edge = rail.sub(x).abs().smoothstep(0.012, 0.37).mul(0.61).add(0.39);
  const door = positionLocal.z.negate().smoothstep(1.34, 2.55).mul(0.48).add(0.52);
  const socket = vec2(x.sub(2.811), z.add(1.88).div(1.5).add(0.5).fract().sub(0.5).mul(1.5))
    .abs()
    .sub(vec2(0.107, 0.151));
  const base = socket.x.max(socket.y).smoothstep(0, 0.108).mul(0.428).add(0.572);
  const hatch = vec2(x.sub(1.791).abs(), z.add(5.4).abs().min(z.add(10.2).abs())).sub(
    vec2(0.43, 0.455),
  );
  const seat = hatch.x.max(hatch.y);
  const cover = seat.smoothstep(-0.009, 0.014).oneMinus();
  const gasket = seat.abs().smoothstep(0.001, 0.049).mul(0.61).add(0.39);
  const lip = z.add(12).div(1.2).fract();
  const joint = lip.min(lip.oneMinus()).smoothstep(0.006, 0.032).mul(0.345).add(0.655);
  const occlusion = contact.mul(edge).mul(door).mul(base).mul(gasket).mul(joint).toVar();
  const tooling = metalSheet.g.sub(0.427);
  const embossed = rubber.max(cover).oneMinus().mul(metal.mul(-0.483).add(0.827));
  const pressure = surface ? surface.a.oneMinus() : float(0);
  const polish = pressure.mul(grip.a.sub(0.5).mul(embossed).add(fleck.mul(0.83)).add(1)).clamp();
  const profile = embossed.mul(polish.mul(-0.702).add(1));
  const relief = grip.a.sub(0.472).mul(profile);
  const alloy = metalSheet.r.sub(0.863).mul(metal);
  const tooth = scars.r.sub(0.5);
  const wear = tooth.mul(0.166).add(fleck.mul(0.253)).add(alloy).add(1);
  const drain = x.sub(2.473).abs().smoothstep(0.034, 0.32).oneMinus();
  const moisture = drain.mul(fleck.add(0.69).smoothstep(0.39, 0.86));
  if (surface)
    material.colorNode = surface.rgb
      .mul(relief.mul(0.478).add(1))
      .mul(wear)
      .mul(moisture.mul(-0.309).add(1))
      .mul(polish.mul(0.542).add(1))
      .mul(occlusion);
  material.aoNode = occlusion;
  const micro = metalSheet.ba.sub(0.502).mul(0.731).add(scars.rg.sub(0.5).mul(0.054));
  const slope = grip.rg.sub(0.502).mul(profile).add(micro).add(0.5);
  material.normalNode = normalMap(vec3(slope, grip.b));
  material.roughnessNode = relief
    .mul(-0.227)
    .add(0.622)
    .sub(metal.mul(0.186))
    .add(rubber.mul(0.116))
    .sub(polish.mul(0.298))
    .add(fleck.mul(0.316))
    .add(tooling.mul(0.424))
    .sub(moisture.mul(0.275))
    .clamp(0.176, 0.929);
  material.metalnessNode = metal
    .mul(0.497)
    .add(0.109)
    .add(polish.mul(0.11))
    .mul(rubber.mul(-0.84).add(1));
  const strip = x.sub(1.17).abs().mul(13).add(1);
  const pool = smoothstep(-11.83, -11.64, positionLocal.z).mul(
    smoothstep(1.61, 1.88, positionLocal.z.negate()),
  );
  const bounce = rail.sub(x).abs().mul(6.4).add(1);
  material.emissiveNode = vec3(0.14, 0.068, 0.022)
    .div(strip.mul(strip))
    .mul(pool)
    .add(vec3(0.068, 0.033, 0.012).div(bounce.mul(bounce)))
    .add(
      reflection(ctx.reflectSky, [0.105, 0.123, 0.14])
        .mul(moisture.mul(0.384).add(metal.mul(0.129)))
        .mul(occlusion),
    );
  return material;
}

export function entranceSign(ctx: ShipContext, index: number, club = 'SKYDIVING CLUB') {
  const sign = artwork(ctx, 1024, 128, (p) => {
    const field = p.createLinearGradient(0, 0, 0, 128);
    field.addColorStop(0, '#0d1822');
    field.addColorStop(0.218, '#263643');
    field.addColorStop(1, '#13222c');
    p.fillStyle = field;
    p.fillRect(0, 0, 1024, 128);
    p.strokeStyle = '#6d8086';
    p.lineWidth = 1.25;
    p.strokeRect(6, 6, 1012, 116);
    for (const side of [-1, 1]) {
      p.save();
      p.translate(96, 63);
      p.scale(side, 1);
      p.strokeStyle = amber;
      p.lineWidth = 6;
      p.beginPath();
      p.moveTo(2, -6);
      p.lineTo(44, -22);
      p.moveTo(2, 9);
      p.lineTo(33, -3);
      p.moveTo(2, 24);
      p.lineTo(22, 16);
      p.stroke();
      p.restore();
    }
    p.textAlign = 'center';
    p.fillStyle = ivory;
    p.font = 'bold 55px Arial, sans-serif';
    p.fillText(club, 420, 83, 505);
    p.fillStyle = amber;
    p.fillRect(706, 31, 3, 66);
    p.font = 'bold 41px Arial, sans-serif';
    p.fillText(ctx.layout.exits[index]!.label.toUpperCase(), 850, 78, 232);
  });
  if (!sign) return;
  const geometry = ctx.bag.track(new THREE.PlaneGeometry(3.2, 0.4));
  const material = ctx.bag.track(new THREE.MeshStandardNodeMaterial({ metalness: 0.097 }));
  const paint = texture(sign).rgb;
  const ink = paint.r.smoothstep(0.11, 0.51);
  const tooth = texture(surfaceStock(ctx), positionLocal.xy.div(0.483)).r.sub(0.5);
  material.roughnessNode = tooth.mul(0.12).add(ink.mul(0.11)).add(0.372);
  material.colorNode = paint.mul(tooth.mul(0.081).add(0.73));
  material.emissiveNode = paint.mul(ink.mul(0.732).add(0.117));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Club sign';
  mesh.receiveShadow = true;
  mesh.rotation.y = Math.PI;
  mesh.position.set(0, 2.59, -1.459);
  return mesh;
}

export function pressureGlass(ctx: ShipContext) {
  const material = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Pressure door glazing',
      roughness: 0.138,
      metalness: 0.213,
      vertexColors: true,
    }),
  );
  const panel = uv();
  const edge = panel.min(panel.oneMinus());
  const inset = edge.x.min(edge.y.mul(1.59));
  const seal = inset.smoothstep(0.014, 0.027).oneMinus();
  const wash = inset.smoothstep(0.023, 0.157).oneMinus();
  const tooth = texture(surfaceStock(ctx), positionLocal.xy.div(vec2(0.44, 0.922)));
  const streak = tooth.a.sub(0.5).mul(wash.mul(0.812).add(0.244));
  const stop = seal.mul(-0.652).add(1);
  const tint = streak.mul(0.532).add(wash.mul(-0.276)).add(1).mul(stop);
  material.colorNode = vec3(tint);
  material.roughnessNode = streak.mul(0.297).add(wash.mul(0.154)).add(0.128).clamp(0.089, 0.46);
  material.emissiveNode = reflection(ctx.reflectSky, [0.093, 0.132, 0.158])
    .mul(tint)
    .mul(wash.mul(-0.235).add(1));
  return material;
}

export function glazing(ctx: ShipContext) {
  const glass = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      name: 'Laminated windbreak',
      color: 0x488291,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.16,
      metalness: 0.12,
    }),
  );
  glass.forceSinglePass = true;
  const angle = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs().clamp();
  const rim = angle.oneMinus().pow(4.5);
  const panel = uv();
  const edge = panel.min(panel.oneMinus());
  const inset = edge.x.mul(1.52).min(edge.y.mul(0.83));
  const film = texture(surfaceStock(ctx), panel.mul(vec2(1.7, 1))).a.sub(0.5);
  const seal = inset.smoothstep(0.002, 0.013).oneMinus();
  const carrier = inset.smoothstep(0.002, 0.069).oneMinus();
  const frit = panel.y.sub(0.062).abs().smoothstep(0.001, 0.005).oneMinus();
  glass.opacityNode = rim
    .mul(0.63)
    .add(0.199)
    .add(seal.mul(0.48))
    .add(film.mul(0.048))
    .add(carrier.mul(0.083))
    .add(frit.mul(0.168))
    .clamp(0.09, 0.95);
  glass.roughnessNode = film.mul(0.169).add(carrier.mul(0.098)).add(0.129);
  const sky = reflection(ctx.reflectSky, [0.187, 0.213, 0.232]);
  glass.emissiveNode = sky.mul(seal.mul(-0.729).add(1)).mul(film.mul(0.146).add(0.9));
  return glass;
}
