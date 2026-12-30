import * as T from 'three/webgpu';
import { face } from './club-clock-face';

const wall = (u: number) => -9.955 + 0.416 * ((u + 0.75) / 6.03) ** 2;
const x = 3.412;
const y = 2.946;
const tangent = (0.832 * (x + 0.75)) / 6.03 ** 2;
export const mount = new T.Matrix4().makeRotationY(-Math.atan(tangent)).setPosition(x, y, wall(x));

const alloy = 0xd3b78a;
const dark = 0x183433;
const seal = 0x252522;

class Assembly {
  private readonly points: number[] = [];
  private readonly normals: number[] = [];
  private readonly pigment: number[] = [];
  private readonly finishes: number[] = [];
  private readonly uv: number[] = [];
  private readonly index: number[] = [];

  add(g: T.BufferGeometry, color: number, rough = 0.34, metal = 0, isFace = false) {
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    const base = this.points.length / 3;
    const c = new T.Color(color);
    for (let i = 0; i < p.count; i++) {
      this.points.push(p.getX(i), p.getY(i), p.getZ(i));
      this.uv.push(p.getX(i), p.getY(i));
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.pigment.push(c.r, c.g, c.b);
      this.finishes.push(rough, metal, isFace ? 1 : 0);
    }
    if (g.index) for (const v of g.index.array) this.index.push(base + v);
    else for (let i = 0; i < p.count; i++) this.index.push(base + i);
    g.dispose();
  }

  turned(color: number, rough: number, metal: number, profile: [number, number][], segments = 112) {
    const shape = profile.map(([r, d]) => new T.Vector2(r, d));
    this.add(new T.LatheGeometry(shape, segments).rotateX(Math.PI / 2), color, rough, metal);
  }

  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.pigment, 3));
    g.setAttribute('finish', new T.Float32BufferAttribute(this.finishes, 3));
    g.setIndex(this.index);
    return g.applyMatrix4(mount);
  }
}

function disk(r: number, z: number, h: number, sides = 32) {
  return new T.CylinderGeometry(r, r, h, sides).rotateX(Math.PI / 2).translate(0, 0, z);
}

function hanger(u: number, r: number, z: number, depth: number) {
  const tab = new T.Shape();
  tab.moveTo(-r, 0.414);
  tab.lineTo(r, 0.414);
  tab.lineTo(r, 0.564);
  tab.absarc(0, 0.564, r, 0, Math.PI, false);
  tab.closePath();
  return new T.ExtrudeGeometry(tab, {
    depth,
    curveSegments: 8,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 1,
  }).translate(u, 0, z);
}

function bracket(b: Assembly) {
  for (const s of [-1, 1]) {
    const u = 0.264 * s;
    b.add(hanger(u, 0.035, 0.0016, 0.0075), seal);
    b.add(hanger(u, 0.031, 0.01, 0.0085), 0x9f8763, 0.4, 0.78);
    b.add(new T.BoxGeometry(0.044, 0.085, 0.023).translate(u, 0.461, 0.024), 0x443728, 0.35, 0.73);
    b.add(disk(0.017, 0.021, 0.006, 18).translate(u, 0.564, 0), dark);
    b.add(disk(0.012, 0.026, 0.009, 6).translate(u, 0.564, 0), alloy, 0.32, 0.87);
    b.add(disk(0.036, 0.014, 0.0268, 18).translate(u, -0.361, 0), seal);
  }
}

export function housing() {
  const b = new Assembly();
  bracket(b);
  b.add(new T.CircleGeometry(0.528, 96).rotateY(Math.PI).translate(0, 0, 0.021), dark);
  b.turned(0x302e28, 0.48, 0.1, [
    [0.524, 0.021],
    [0.543, 0.025],
    [0.548, 0.035],
    [0.548, 0.049],
  ]);
  b.turned(dark, 0.28, 0.21, [
    [0.54, 0.041],
    [0.564, 0.041],
    [0.578, 0.051],
    [0.578, 0.126],
  ]);
  b.turned(0x9d805a, 0.31, 0.81, [
    [0.576, 0.062],
    [0.58, 0.064],
    [0.58, 0.079],
    [0.576, 0.081],
  ]);
  b.turned(0x9d835f, 0.34, 0.7, [
    [0.577, 0.102],
    [0.585, 0.106],
    [0.586, 0.13],
  ]);
  b.turned(alloy, 0.26, 0.87, [
    [0.584, 0.123],
    [0.591, 0.129],
    [0.591, 0.15],
    [0.586, 0.156],
    [0.569, 0.157],
    [0.564, 0.153],
    [0.564, 0.147],
  ]);
  b.turned(seal, 0.48, 0, [
    [0.567, 0.151],
    [0.556, 0.151],
    [0.551, 0.147],
    [0.551, 0.108],
  ]);
  b.turned(0x937b55, 0.32, 0.74, [
    [0.553, 0.136],
    [0.548, 0.134],
    [0.548, 0.118],
    [0.545, 0.11],
  ]);
  face((geometry, color) => b.add(geometry, color, 0.408, 0.025, true));
  b.add(disk(0.042, 0.115, 0.009), 0x6d5841, 0.34, 0.73);
  b.add(disk(0.029, 0.129, 0.024), 0x9e8157, 0.3, 0.75);
  b.add(disk(0.034, 0.136, 0.009), dark, 0.24, 0.31);
  b.turned(
    alloy,
    0.22,
    0.89,
    [
      [0.027, 0.139],
      [0.026, 0.142],
      [0.02, 0.144],
      [0.01, 0.144],
    ],
    32,
  );
  b.add(disk(0.011, 0.143, 0.003), 0x775838, 0.28, 0.71);
  b.add(new T.BoxGeometry(0.012, 0.002, 0.001).rotateZ(0.36).translate(0, 0, 0.1449), seal);
  return b.build();
}

export function hand(seconds: boolean) {
  const b = new Assembly();
  const shape = new T.Shape();
  const outline = seconds
    ? [
        [-0.017, -0.127],
        [-0.017, -0.072],
        [-0.012, -0.067],
        [-0.012, 0.399],
        [-0.017, 0.415],
        [0, 0.519],
        [0.017, 0.415],
        [0.012, 0.399],
        [0.012, -0.067],
        [0.017, -0.072],
        [0.017, -0.127],
      ]
    : [
        [-0.026, -0.045],
        [-0.024, 0.193],
        [0, 0.258],
        [0.024, 0.193],
        [0.026, -0.045],
      ];
  for (const [i, p] of outline.entries()) {
    if (i === 0) shape.moveTo(p[0]!, p[1]!);
    else shape.lineTo(p[0]!, p[1]!);
  }
  const plate = new T.ExtrudeGeometry(shape, {
    depth: 0.003,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 1,
  });
  b.add(plate.translate(0, 0, seconds ? 0.128 : 0.121), seconds ? 0xd43d24 : 0x173e38, 0.31, 0.09);
  return b.build();
}

export function glass() {
  const skin = new T.CylinderGeometry(0.553, 0.553, 0.003, 112).rotateX(Math.PI / 2);
  return skin.translate(0, 0, 0.149).applyMatrix4(mount);
}

export function shadow() {
  const g = new T.PlaneGeometry(1.61, 1.67, 28, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = x + p.getX(i);
    p.setXYZ(i, u, y + p.getY(i), wall(u) + 0.0007);
  }
  g.computeVertexNormals();
  return g;
}
