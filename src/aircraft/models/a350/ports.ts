import type { DisposableBag } from '@engine/core/disposable';
import { createPaint } from '@engine/three/canvas-texture';
import { color, materialEmissive, mix, texture } from 'three/tsl';
import {
  BufferAttribute,
  MeshStandardNodeMaterial,
  type BufferGeometry,
  type Mesh,
  type MeshStandardMaterial,
} from 'three/webgpu';
import { reflection } from '@/plugins/sdk/surface';
import type { AircraftEnvironment } from '../../runtime';
import { portY, portZ } from './passenger-camera';

const shades = [0, 0.12, 0.54, 1, 0, 0.27, 0.91, 0];
export const exitStations = [6.82, 23.3, 42.38, 59.53];
const isExit = (z: number) => exitStations.some((d) => Math.abs(z + 36.895 - d) < 0.04);

function eachPair(shape: BufferGeometry, visit: (station: number, indices: number[]) => void) {
  const p = shape.getAttribute('position');
  const order = Array.from({ length: p.count }, (_, i) => i)
    .filter((i) => p.getZ(i) + 36.895 > 6 && Math.abs(p.getY(i) - portY) < 0.27)
    .toSorted((a, b) => p.getZ(a) - p.getZ(b));
  let first = 0;
  while (first < order.length) {
    const near = p.getZ(order[first]!);
    let end = first + 1;
    while (end < order.length && p.getZ(order[end]!) - near < 0.39) end++;
    const far = p.getZ(order[end - 1]!);
    visit((near + far) * 0.5, order.slice(first, end));
    first = end;
  }
}

export function seatPorts(mesh: Mesh, material: 'Inlay' | 'Vane', bag: DisposableBag) {
  if (!mesh.geometry.getAttribute('position')?.count) return;
  const shape = bag.track(mesh.geometry.clone());
  const p = shape.getAttribute('position');
  const inset = (i: number, depth: number) => p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * depth);
  if (material === 'Inlay') {
    eachPair(shape, (station, indices) => {
      const size = isExit(station) ? 0.59 : 1;
      for (const i of indices) {
        const dz = Math.max(0, Math.abs(p.getZ(i) - station) / size - 0.019);
        const dy = Math.max(0, Math.abs(p.getY(i) - portY) / size - 0.086);
        if (Math.hypot(dz, dy) > 0.148) inset(i, 0.009);
      }
    });
  } else {
    for (let i = 0; i < p.count; i++) {
      const station = p.getZ(i) + 36.895;
      const y = p.getY(i);
      if (y < -0.5 && station < 2.6 && station > (y < -1.7 ? 2.5 : 2.48)) inset(i, 0.024);
    }
  }
  mesh.geometry = shape;
}

export function cabinUv(shape: BufferGeometry) {
  const p = shape.getAttribute('position');
  const uv = new BufferAttribute(new Float32Array(p.count * 2), 2);
  let seed = 13857;
  const blind = () =>
    Math.floor(((seed = Math.imul(seed, 16807) >>> 0) / 4294967296) * shades.length);
  eachPair(shape, (station, indices) => {
    const exit = isExit(station);
    const left = exit ? 0 : blind();
    const right = exit || Math.abs(station - portZ) < 0.02 ? 0 : blind();
    for (const i of indices) {
      const variant = p.getX(i) > 0 ? right : left;
      const t = (p.getZ(i) - station) / 0.36 + 0.5;
      const v = 0.5 - (p.getY(i) - portY) / 0.5;
      uv.setXY(i, (variant + t) / shades.length, v);
    }
  });
  return uv;
}

export function cabinLights(
  mesh: Mesh,
  glass: MeshStandardMaterial,
  bag: DisposableBag,
  reflectSky?: AircraftEnvironment['reflectSky'],
) {
  if (!mesh.geometry.getAttribute('position')?.count || typeof document === 'undefined') {
    if (!glass.emissiveMap && glass.emissive.getHex() === 0) glass.emissive.set(0xffc37c);
    return;
  }
  const shape = bag.track(mesh.geometry.clone());
  shape.setAttribute('uv', cabinUv(shape));
  mesh.geometry = shape;
  const { ctx, texture: lights } = createPaint(shades.length * 64, 96, bag);
  for (const [i, blind] of shades.entries()) {
    const x = i * 64;
    const spill = ctx.createRadialGradient(x + 33, 31, 2, x + 32, 36, 55);
    spill.addColorStop(0, i % 3 === 1 ? '#f8eddd' : '#fff4de');
    spill.addColorStop(0.51, i % 3 === 1 ? '#ebd7b7' : '#eac29c');
    spill.addColorStop(1, '#594e4c');
    ctx.fillStyle = spill;
    ctx.fillRect(x, 0, 64, 96);
    const lip = 8 + blind * 81;
    ctx.fillStyle = '#4a4140';
    ctx.fillRect(x, 0, 64, lip);
    ctx.fillStyle = '#9c8775';
    ctx.fillRect(x, lip, 64, 2);
    ctx.fillStyle = '#322c31bc';
    ctx.beginPath();
    ctx.roundRect(x + 9 + (i % 3) * 14, 69 + (i % 2) * 5, 24, 35, 5);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(x, 0, 64, lip);
    ctx.restore();
  }
  glass.emissive.set(0xffe4cc);
  glass.emissiveMap = lights;
  if (!reflectSky) return;
  const cabin = bag.track(
    new MeshStandardNodeMaterial({
      name: glass.name,
      emissive: glass.emissive,
      emissiveMap: lights,
      side: glass.side,
      roughness: 0.123,
      envMapIntensity: 0.38,
    }),
  );
  cabin.colorNode = mix(color(0x162934), color(0x7b888e), texture(lights).a.oneMinus());
  cabin.emissiveNode = materialEmissive.add(reflection(reflectSky, [0.058, 0.074, 0.084]));
  return cabin;
}
