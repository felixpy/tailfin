import * as T from 'three/webgpu';
import { bake, box, frame, rail, screw, type Finishes } from './cockpit-hardware';
import type { ShipContext } from './spec';

export const shafts = {
  'sky-gate': { offsets: [-39, 39], width: 19, depth: 39 },
  corona: { offsets: [0], width: 64, depth: 48 },
  nadir: { offsets: [0], width: 40, depth: 49 },
} as const;
const height = 239;
const travel = { front: -134, rear: 119 };
const middle = (travel.front + travel.rear) * 0.5;
const span = travel.rear - travel.front;
const slideLength = 66;

function outline(path: T.Path, width: number, depth: number, r: number) {
  const x = width * 0.5;
  const y = depth * 0.5;
  path.moveTo(-x + r, -y);
  path.lineTo(x - r, -y);
  path.quadraticCurveTo(x, -y, x, -y + r);
  path.lineTo(x, y - r);
  path.quadraticCurveTo(x, y, x - r, y);
  path.lineTo(-x + r, y);
  path.quadraticCurveTo(-x, y, -x, y - r);
  path.lineTo(-x, -y + r);
  path.quadraticCurveTo(-x, -y, -x + r, -y);
}

function surround(
  parent: T.Group,
  finish: T.Material,
  outer: [number, number, number],
  inner: [number, number, number],
  y: number,
  thickness: number,
  bevel: number,
) {
  const profile = new T.Shape();
  const opening = new T.Path();
  outline(profile, ...outer);
  outline(opening, ...inner);
  profile.holes.push(opening);
  const g = new T.ExtrudeGeometry(profile, {
    depth: thickness - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  g.rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(g, finish);
  mesh.position.y = y + bevel;
  parent.add(mesh);
}

function bellows(width: number) {
  const folds = 9;
  const sheet = new T.PlaneGeometry(width, 1, 4, folds * 6);
  const vertices = sheet.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const z = 0.5 - vertices.getY(i);
    const x = vertices.getX(i);
    const rise = 1 - Math.cos(z * folds * Math.PI * 2);
    const crown = 1 - ((2 * x) / width) ** 2;
    vertices.setXYZ(i, x, 232.5 + rise * 2.8 + crown * 0.8, z * 100);
  }
  sheet.computeVertexNormals();
  return sheet;
}

function pointer(g: T.Group, m: Finishes, side: number, x: number) {
  const lip = x + 8;
  const dx = 75 - lip;
  const dy = 21;
  const reach = Math.hypot(dx, dy);
  const sx = (dy * 2.3) / reach;
  const sy = (dx * 2.3) / reach;
  box(g, m.rubber, [side * x, 251, 0], [19, 5, 12], 1.8);
  box(g, m.ivory, [side * (x + 1), 253.5, 0], [17, 1, 3], 0.4);
  rail(g, m.rubber, [side * lip, 252, 0], [side * 75, 252 - dy, 0], 5, 12, 1.8);
  rail(
    g,
    m.ivory,
    [side * (lip + sx), 252 + sy, 0],
    [side * (75 + sx), 252 - dy + sy, 0],
    1.1,
    3,
    0.4,
  );
}

export function thrustGuide(
  root: T.Group,
  lever: T.Group,
  m: Finishes,
  ctx: ShipContext,
  scaleHeight: number,
) {
  const { offsets, width, depth } = shafts[ctx.id];
  const fixed = new T.Group();
  const slide = new T.Group();
  const pointers = new T.Group();
  const seals = [new T.Group(), new T.Group()] as const;
  const channel = width + 23;
  const hole: [number, number, number] = [channel, span, 5];
  const slot: [number, number, number] = [width + 3, depth + 11, 7];
  for (const x of offsets) {
    const bed = frame(fixed, [x, 0, middle]);
    surround(bed, m.rubber, [channel + 19, span + 11, 10], hole, 209, 12, 0.5);
    surround(bed, m.carbon, [channel + 17, span + 10, 9], hole, 221, 24, 1.2);
    surround(bed, m.satin, [channel + 15, span + 9, 8], hole, 245, 3, 0.8);
    const runner = frame(slide, [x, 0, 0]);
    surround(runner, m.satin, [channel - 5, slideLength - 2, 6], slot, 233, 11, 1);
    surround(
      runner,
      m.rubber,
      [width + 13, slideLength - 2, 6],
      [width + 2, depth + 12, 7],
      244,
      4,
      0.7,
    );
    for (const s of [-1, 1]) {
      const edge = s * (channel * 0.5 + 4.5);
      const lip = frame(bed, [edge, 248, 0], -Math.PI / 2);
      for (const end of [-1, 1]) screw(lip, m, 0, end * (span * 0.5 - 6), 0);
      if (s * x >= 0) {
        box(fixed, m.liner, [s * 81, 222, -5], [28, 4, 197], 1.6);
        box(runner, m.satin, [s * (channel * 0.5 - 4), 246.5, 0], [7, 8, 21], 2);
        pointer(pointers, m, s, Math.abs(edge + x));
      }
    }
    for (const seal of seals) {
      const cover = new T.Mesh(bellows(channel - 1), m.rubber);
      cover.position.x = x;
      seal.add(cover);
    }
  }
  const [front, rear] = seals;
  fixed.name = 'Throttle channels';
  slide.name = 'Throttle slide';
  for (const part of [fixed, slide, pointers, ...seals]) {
    root.add(bake(part, ctx));
    part.position.copy(lever.position);
  }
  front.position.z += (travel.front - 1) * 0.001;
  rear.position.z += (travel.rear + 1) * 0.001;
  rear.rotation.y = Math.PI;
  return () => {
    const tangent = Math.tan(lever.rotation.x);
    const z = height * tangent;
    slide.position.z = lever.position.z + z * 0.001;
    pointers.position.z = lever.position.z + scaleHeight * tangent * 0.001;
    front.scale.z = (z - slideLength / 2 - travel.front + 2) / 100;
    rear.scale.z = (travel.rear - z - slideLength / 2 + 2) / 100;
  };
}
