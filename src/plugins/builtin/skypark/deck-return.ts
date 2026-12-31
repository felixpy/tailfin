import * as THREE from 'three/webgpu';
import { deckFrame } from './deck-frame';
import type { ShipContext } from './spec';

const callX = -1.35;
const callZ = -1.593;

export function isAtDeckReturn(x: number, z: number) {
  return x >= callX - 0.15 && x <= 1.14 && z >= -3.31 && z <= callZ;
}

const landings = new WeakMap<ShipContext, THREE.Group>();

function etching(ctx: ShipContext, group: THREE.Group) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const canvas = new OffscreenCanvas(1536, 192);
  const p = canvas.getContext('2d');
  if (!p) return;
  p.fillStyle = p.strokeStyle = '#fff6df';
  p.lineWidth = 10;
  p.lineCap = p.lineJoin = 'round';
  p.font = 'bold 104px Arial, sans-serif';
  p.fillText('CABINS', 227, 133);
  p.fillText('LIFT', 1164, 133);
  p.beginPath();
  p.moveTo(65, 46);
  p.lineTo(65, 143);
  p.moveTo(65, 117);
  p.lineTo(187, 117);
  p.lineTo(187, 143);
  p.stroke();
  p.beginPath();
  p.arc(91, 87, 15, 0, Math.PI * 2);
  p.fill();
  p.beginPath();
  p.roundRect(115, 76, 77, 31, [4, 20, 4, 4]);
  p.fill();
  for (const direction of [-1, 1]) {
    const x = 1050 + direction * 34;
    const y = 96 + direction * 48;
    p.beginPath();
    p.moveTo(x, 96 - direction * 48);
    p.lineTo(x, y);
    p.moveTo(x - 24, y - direction * 26);
    p.lineTo(x, y);
    p.lineTo(x + 24, y - direction * 26);
    p.stroke();
  }
  const map = ctx.bag.track(new THREE.CanvasTexture(canvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const ink = ctx.bag.track(
    new THREE.MeshStandardNodeMaterial({
      map,
      transparent: true,
      depthWrite: false,
      roughness: 0.48,
      emissive: 0x958d7a,
    }),
  );
  const sign = new THREE.Mesh(ctx.bag.track(new THREE.PlaneGeometry(2.08, 0.26)), ink);
  sign.name = 'Cabins · lift';
  sign.rotation.y = Math.PI;
  sign.position.set(0, 1.792, -1.52);
  sign.receiveShadow = true;
  group.add(sign);
}

function landing(ctx: ShipContext) {
  const group = new THREE.Group();
  group.name = 'Cabin lift call station';
  const { steel, graphite, lights } = deckFrame(ctx);
  const x = callX;
  const y = 1.22;
  graphite.box(0x151f26, [x, y, -1.54], 0.159, 0.327, 0.055, 0.018);
  steel.box(0xbcc7c9, [x, y, -1.566], 0.14, 0.306, 0.02, 0.009);
  for (const h of [y - 0.127, y + 0.127]) {
    steel.rod(0x55616a, [x, h, -1.575], [x, h, -1.578], 0.006);
    graphite.rod(0x121a20, [x, h, -1.577], [x, h, -1.579], 0.003, 6);
  }
  graphite.rod(0x16212c, [x, y, -1.575], [x, y, -1.58], 0.054, 32);
  steel.rod(0xc2965a, [x, y, -1.579], [x, y, -1.587], 0.051, 32);
  lights.rod(0xffbb67, [x, y, -1.586], [x, y, -1.589], 0.044, 32);
  graphite.rod(0x16212c, [x, y, -1.588], [x, y, callZ], 0.038, 32);
  for (const side of [-1, 1]) {
    for (const dx of [-0.013, 0.013])
      lights.rod(0xfadca7, [x, y + side * 0.019, callZ], [x + dx, y + side * 0.007, callZ], 0.002);
  }
  steel.bake(ctx, group);
  graphite.bake(ctx, group);
  lights.bake(ctx, group, false);
  etching(ctx, group);
  return group;
}

export function addDeckReturn(ctx: ShipContext, deck: THREE.Group) {
  let station = landings.get(ctx);
  if (!station) {
    station = landing(ctx);
    landings.set(ctx, station);
  }
  deck.add(station.clone());
}
