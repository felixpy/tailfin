import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleContext } from '@/plugins/sdk';
import type { V } from '@/plugins/sdk/orbital/room-parts';

const places = {
  manifoldGauge: [0, 0, 256, 256],
  returnGauge: [256, 0, 256, 256],
  oxygen: [0, 264, 218, 43],
  airLine: [0, 316, 218, 43],
  nitrogen: [0, 368, 218, 43],
  service: [240, 264, 264, 64],
  reset: [240, 336, 264, 58],
  seal: [512, 0, 512, 96],
  air: [512, 96, 512, 64],
  manifold: [512, 160, 512, 64],
  clamp: [512, 224, 512, 96],
} as const;

export function pressureScale(
  c: CanvasRenderingContext2D,
  unit: string,
  step: number,
  label: string,
) {
  const cream = '#f0e1c5',
    carbon = '#161b20';
  function digit(text: string, x: number, y: number, size: number, color: string) {
    c.font = '900 ' + size + 'px Menlo, monospace';
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  c.beginPath();
  c.arc(0, 0, 125, 0, Math.PI * 2);
  c.fillStyle = cream;
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let j = 0; j <= 40; j++) {
    const a = Math.PI * (0.75 + (1.5 * j) / 40);
    const x = Math.cos(a),
      y = Math.sin(a);
    const col = j > 35 ? '#b13017' : carbon;
    c.lineWidth = j % 5 ? 1.6 : 3.6;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(x * 116, y * 116);
    c.lineTo(x * (j % 5 ? 103 : 93), y * (j % 5 ? 103 : 93));
    c.stroke();
    if (j % 5 === 0) digit('' + (j / 5) * step, x * 73, y * 73, step === 25 ? 15 : 16, col);
  }
  digit(unit, 0, 41, 18, carbon);
  digit(label, 0, 64, 12, carbon);
}
function draw(c: CanvasRenderingContext2D) {
  const cream = '#f0e1c5',
    carbon = '#161b20',
    hazard = '#ed9a2e';
  function ink(text: string, x: number, y: number, size: number, color: string, mono = false) {
    c.font =
      '900 ' + size + 'px ' + (mono ? 'Menlo, monospace' : 'Helvetica Neue, Arial, sans-serif');
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  for (const [i, unit] of ['bar', 'kPa'].entries()) {
    c.save();
    c.translate(128 + i * 256, 128);
    pressureScale(c, unit, i ? 20 : 1, i ? 'RETURN' : 'REG');
    c.restore();
  }
  for (const [i, label] of ['G01 / OXYGEN', 'G02 / AIR', 'G03 / NITROGEN'].entries()) {
    ink(label, 9, 296 + i * 52, 23, cream, true);
  }
  ink('INLET  /  C', 254, 312, 35, cream, true);
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, label] of ['A', 'B', 'RES'].entries()) {
    ink(label, 372 + (i - 1) * 83, 365, 20, cream, true);
  }
  c.restore();
  ink('C / 08', 532, 72, 71, cream);
  c.fillStyle = hazard;
  c.fillRect(785, 19, 3, 58);
  ink('CREW', 813, 44, 31, cream, true);
  ink('QUARTERS', 812, 77, 30, '#ffc282', true);
  c.fillStyle = carbon;
  c.fillRect(...places.air);
  c.fillRect(...places.manifold);
  ink('02   /   RETURN AIR', 538, 144, 39, cream, true);
  ink('01   /   MANIFOLD', 538, 209, 39, cream, true);
  c.fillStyle = hazard;
  c.fillRect(...places.clamp);
  ink('SEAL LOCK', 579, 294, 67, carbon, true);
  c.globalCompositeOperation = 'destination-out';
  let state = 989;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < 6443; i++) {
    c.globalAlpha = 0.17 + next() * 0.83;
    c.fillRect(1024 * next(), 512 * next(), 0.75 + next() ** 5 * 12, 0.3 + next() * 2.2);
  }
}

export function markings(ctx: VehicleContext) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  if (c) draw(c);
  const map = ctx.bag.track(new THREE.CanvasTexture(canvas));
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  const material = ctx.bag.track(
    new THREE.MeshStandardMaterial({
      map,
      alphaTest: 0.39,
      roughness: 0.74,
      emissiveMap: map,
      emissive: 0x958f80,
      name: 'Selene · pressure and utility stencils',
    }),
  );
  const planes: THREE.BufferGeometry[] = [];
  function mark(tag: keyof typeof places, p: V, width: number, yaw = Math.PI) {
    const [x, y, w, h] = places[tag];
    const g = new THREE.PlaneGeometry(width, (width * h) / w);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (x + 2 + uv.getX(i) * (w - 4)) / 1024,
        1 - (y + h - 2 - uv.getY(i) * (h - 4)) / 512,
      );
    }
    g.rotateY(yaw);
    planes.push(g.translate(...p));
  }
  mark('seal', [0, 2.57, 3.153], 0.838);
  mark('air', [2.156, 2.09, 3.234], 0.533);
  mark('manifold', [-2.12, 2.076, 3.141], 0.469);
  for (const s of [-1, 1]) mark('clamp', [s * 3.195, 1.258, -3.2394], 0.136, 0);
  for (const [i, name] of (['nitrogen', 'airLine', 'oxygen'] as const).entries()) {
    const x = -2.12 + (i - 1) * 0.344;
    mark('manifoldGauge', [x, 1.792, 3.025], 0.159);
    mark(name, [x, 1.235, 3.071], 0.186);
  }
  mark('returnGauge', [-3.054, 1.476, -2.501], 0.141, Math.PI / 2);
  mark('reset', [-3.086, 1.242, -2.501], 0.231, Math.PI / 2);
  mark('service', [-3.101, 1.667, -2.501], 0.155, Math.PI / 2);
  const merged = ctx.bag.track(mergeGeometries(planes));
  for (const g of planes) g.dispose();
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = material.name;
  mesh.receiveShadow = true;
  return mesh;
}
