import * as T from 'three/webgpu';
import { Kit } from './club-kit-parts';
import { frontChaise } from './lounge-plan';
import { dampRing, pearls } from './club-deck-moisture';
import { wristwatch } from './club-deck-watch';
import { slide } from './club-kit-slides';
import { bevel } from './club-lockers-stock';
import { circle, patch, type Parts, type Point } from './furniture-parts';

const brass = 0xb58c54;
const light = 0xe1cca1;
const top = 0.513;

function lime(k: Parts, at: Point) {
  const angle = -0.4;
  const notch = 0.148;
  const step = (circle - notch * 2) / 8;
  const frame = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle + Math.PI / 2);
  for (const [r, d, tint] of [
    [0.027, 0.0053, 0x81a52f],
    [0.0248, 0.0056, 0xfffccb],
  ] as const) {
    const fruit = new T.CylinderGeometry(r, r, d, 40, 1, false, notch, 8 * step);
    k.add('ceramic', tint, fruit.rotateX(Math.PI / 2).applyQuaternion(frame), at);
  }
  for (const side of [-1, 1]) {
    const cut = new T.PlaneGeometry(0.0056, 0.027)
      .translate(0, -0.0135, 0)
      .rotateY((-side * Math.PI) / 2)
      .rotateZ(side * notch)
      .applyQuaternion(frame);
    k.add('ceramic', 0xd5e98b, cut, at);
  }
  for (let i = 0; i < 8; i++) {
    for (const side of [-1, 1]) {
      const pulp = new T.RingGeometry(
        0.0023 + 0.0006 * Math.sin(13 * i),
        0.0227 + 0.0004 * Math.sin(19 * i),
        8,
        3,
        -Math.PI / 2 + notch + step * i + 0.019,
        step - 0.038,
      );
      const vertices = pulp.getAttribute('position');
      const shades: number[] = [];
      for (let j = 0; j < vertices.count; j++) {
        const seed = Math.sin(341.92 * (j + 37 * i));
        const glint = 1.19 + 0.32 * seed + 0.16 * Math.sin(j * 7.1);
        shades.push(glint, glint, glint);
        vertices.setZ(j, 0.00013 * seed);
      }
      pulp.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
      pulp.computeVertexNormals();
      if (side < 0) pulp.rotateY(Math.PI);
      k.add(
        'ceramic',
        i % 3 ? 0xc8eb74 : 0xdaef83,
        pulp.translate(0, 0, side * 0.0031).applyQuaternion(frame),
        at,
      );
    }
  }
}

function condensation(k: Parts, [x, y, z]: Point) {
  for (let i = 0; i < 36; i++) {
    const a = i * 2.4 + Math.sin(i * 61) * 0.28;
    const spread = Math.sin(i * 41.93);
    const r = 0.00118 + 0.00062 * spread;
    const h = 0.064 + 0.044 * Math.cos(i * 82.635);
    const radius = 0.033 + ((h - 0.019) * 0.006) / 0.142 - 0.14 * r;
    const drop = new T.SphereGeometry(r, 6, 4, 0, Math.PI);
    drop.scale(1, 1.27 + 0.38 * spread, 0.72).rotateY(a);
    k.add('glass', 0xe5faf7, drop, [x + radius * Math.sin(a), y + h, z + radius * Math.cos(a)]);
  }
}

function highball(k: Parts) {
  const x = 0.044,
    z = -0.017;
  k.contact([x, top, z], 0.161, 0.153, 0.65);
  k.turned(
    'ceramic',
    0xb4774e,
    [x, top, z],
    [
      [0.062, 0],
      [0.065, 0.003],
      [0.064, 0.006],
      [0.062, 0.0073],
      [0.059, 0.0073],
      [0.058, 0.006],
      [0, 0.006],
    ],
    48,
  );
  k.turned(
    'metal',
    brass,
    [x, top, z],
    [
      [0.053, 0.0062],
      [0.0517, 0.0062],
    ],
    48,
  );
  k.place(
    x,
    z,
    0,
    (pad) => {
      dampRing(pad, [-0.006, 0, 0.01], 0.029);
      pearls(pad, [
        [-0.045, 0.018, 0.0033],
        [-0.038, 0.025, 0.0017],
        [-0.028, 0.037, 0.0022],
      ]);
    },
    top + 0.006,
  );
  const p: Point = [x + 0.009, top + 0.006, z - 0.007];
  k.contact(p, 0.099, 0.099, 0.68);
  k.turned(
    'glass',
    0xc3ddd5,
    p,
    [
      [0, 0.0043],
      [0.021, 0.0031],
      [0.0265, 0.0009],
      [0.0285, 0],
      [0.03, 0.0004],
      [0.032, 0.001],
      [0.0327, 0.002],
      [0.033, 0.006],
      [0.033, 0.019],
      [0.039, 0.161],
      [0.0387, 0.163],
      [0.0379, 0.164],
      [0.0364, 0.164],
      [0.0353, 0.163],
      [0.035, 0.161],
      [0.029, 0.019],
      [0.028, 0.018],
      [0.026, 0.017],
      [0, 0.019],
    ],
    48,
  );
  condensation(k, p);
  const liquid = patch(48, 12, (u, v) => {
    const row = Math.round(12 * v);
    const h = 0.087 * T.MathUtils.clamp((row - 1) / 8, 0, 1);
    const edge = row === 9 ? 0.0015 : row === 10 ? 0.0003 : 0;
    const inset = row === 10 ? 0.0011 : row === 11 ? 0.0034 : 0;
    const r = v === 0 || v === 1 ? 0 : 0.029 + (0.006 * h) / 0.142 - inset;
    return [Math.sin(u * circle) * r, 0.0192 + h + edge, Math.cos(u * circle) * r];
  });
  const colors: number[] = [];
  const uv = liquid.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i);
    const color = new T.Color(0xd72f10).lerp(
      new T.Color(0xffb133),
      T.MathUtils.smoothstep(v, 0.145, 0.68),
    );
    color.multiplyScalar(1.08 + 0.65 * T.MathUtils.smoothstep(v, 0.31, 0.77));
    colors.push(color.r, color.g, color.b);
  }
  liquid.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  k.add('ceramic', 0xffffff, liquid, p);
  for (const [a, b, c] of [
    [0.008, 0.101, 0.012],
    [-0.013, 0.103, -0.009],
  ] as const)
    k.add(
      'glass',
      0xe4f3e5,
      bevel(0.022, 0.023, 0.021, 0.004)
        .rotateY(17 * c)
        .rotateX(18 * a),
      [p[0] + a, p[1] + b, p[2] + c],
    );
  const straw = new T.Vector3(0.028, 0.21, -0.037);
  const line = straw.clone().normalize();
  const frame = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), line);
  const tube = new T.CylinderGeometry(0.0027, 0.0027, straw.length(), 14, 1, true);
  const s: Point = [p[0] + 0.014, p[1] + 0.124, p[2] - 0.0185];
  k.add('metal', light, tube.applyQuaternion(frame), s);
  const lip = new T.RingGeometry(0.0021, 0.0027, 14).rotateX(-Math.PI / 2);
  k.add('metal', light, lip.translate(0, straw.length() / 2, 0).applyQuaternion(frame), s);
  const bore = new T.CircleGeometry(0.0022, 14).rotateX(-Math.PI / 2);
  k.add(
    'ceramic',
    0x302b23,
    bore.translate(0, straw.length() / 2 - 0.0001, 0).applyQuaternion(frame),
    s,
  );
  lime(k, [p[0] - 0.0144, p[1] + 0.177, p[2] + 0.0341]);
}

function tray(k: Parts) {
  k.contact([0, 0, 0], 0.63, 0.62, 0.32);
  k.turned(
    'teak',
    0x986441,
    [0, 0, 0],
    [
      [0, 0.476],
      [0.208, 0.476],
      [0.22, 0.487],
      [0.22, 0.49],
      [0.217, 0.492],
      [0.217, 0.497],
      [0.22, 0.499],
      [0.22, 0.511],
      [0.217, top],
      [0, top],
    ],
    72,
  );
  k.turned(
    'metal',
    brass,
    [0, 0, 0],
    [
      [0.218, 0.503],
      [0.223, 0.505],
      [0.224, 0.507],
      [0.223, 0.515],
      [0.225, 0.519],
      [0.225, 0.5215],
      [0.223, 0.524],
      [0.218, 0.524],
      [0.215, 0.522],
      [0.214, 0.51],
    ],
    72,
  );
  k.turned(
    'metal',
    0x967149,
    [0, 0, 0],
    [
      [0.209, 0.476],
      [0.219, 0.48],
      [0.222, 0.483],
      [0.222, 0.487],
      [0.219, 0.49],
    ],
    72,
  );
  k.turned(
    'metal',
    light,
    [0, 0, 0],
    [
      [0.178, top + 0.0004],
      [0.175, top + 0.0004],
    ],
    72,
  );
  k.turned(
    'metal',
    0xa07949,
    [0, 0, 0],
    [
      [0.149, 0.184],
      [0.155, 0.186],
      [0.155, 0.194],
      [0.149, 0.196],
      [0.149, 0.184],
    ],
    30,
  );
  for (let i = 0; i < 3; i++) {
    k.place(0, 0, 2.0943951 * i + 0.293, (leg) => {
      const tilt = Math.atan2(0.053, 0.464);
      leg.contact([0, 0, 0.172], 0.099, 0.102, 0.74);
      leg.add(
        'metal',
        brass,
        new T.CylinderGeometry(0.012, 0.008, 0.469, 14),
        [0, 0.244, 0.1455],
        -tilt,
      );
      leg.turned(
        'ceramic',
        0x292322,
        [0, 0, 0.172],
        [
          [0.014, 0],
          [0.014, 0.013],
          [0, 0.013],
        ],
        12,
      );
      leg.turned(
        'metal',
        light,
        [0, 0, 0.12],
        [
          [0.018, 0.452],
          [0.022, 0.458],
          [0.022, 0.475],
          [0.034, 0.478],
        ],
        14,
      );
    });
  }
  highball(k);
  wristwatch(k, top);
}

function sandals(b: Parts) {
  const { x, z, yaw } = frontChaise;
  b.place(x, z, yaw, (chair) => {
    for (const [side, across, along, turn] of [
      [-1, -0.474, -0.68, -1.32],
      [1, -0.45, -0.482, -0.966],
    ] as const) {
      chair.place(across, along, turn, (k) => {
        const kit = new Kit();
        const loop = slide(kit.item([0, 0, 0]), side, {
          tread: [0x73432a, 0.66],
          foam: [0xc5976c, 0.49],
          footbed: [0xfbe3bc, 0.43],
          band: [0xd86948, 0.32],
          piping: [0xfff1c7, 0.36],
        });
        k.add('ceramic', 0xffffff, kit.geometry(), [0, 0, 0]);
        k.contact([0, 0, 0.054], 0.167, 0.24, 0.76);
        k.contact([0, 0, -0.059], 0.19, 0.242, 0.82);
        for (const [pick, station, radius] of [
          [5, 0.43, 0.0023],
          [7, 0.695, 0.0015],
          [11, 0.43, 0.001],
          [13, 0.92, 0.0018],
          [14, 0.695, 0.0012],
          [17, 0.695, 0.0024],
        ] as const) {
          const u = (pick + side) / 22;
          const normal = (u - 0.5) * Math.PI;
          const point = loop(u, station, 0.0045);
          const bead = new T.SphereGeometry(radius, 6, 4, 0, Math.PI);
          bead
            .scale(1, 1.3, 0.62)
            .translate(0, 0, -0.00018)
            .rotateX(-Math.PI / 2)
            .rotateZ(-normal);
          k.add('glass', 0xc9ebe4, bead, point);
        }
      });
    }
  });
}

export function drinks(b: Parts) {
  b.place(1.828, 6.769, 0.156, tray);
  sandals(b);
}
