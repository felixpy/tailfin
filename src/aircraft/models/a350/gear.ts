import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DisposableBag } from '@engine/core/disposable';

export const LANDING_GEAR_NAMES = {
  nose: 'LandingGear_Nose',
  left: 'LandingGear_Main_L',
  right: 'LandingGear_Main_R',
} as const;

export const LANDING_GEAR_RETRACT_RAD = THREE.MathUtils.degToRad(95);

const NOSE_Z = 5.43 - 36.895;
const WHEELBASE = 32.48;
const TRACK = 10.73;
const MAIN_RAKE = 0.66;
const NOSE_HINGE_Y = -1.55;
const MAIN_HINGE_Y = -2.05;
const NOSE_STROKE = 0.76;
const CONTACT_Y = -6.22;
const NOSE_RADIUS = 0.53;
const NOSE_AXLE_Y = CONTACT_Y + NOSE_RADIUS - NOSE_HINGE_Y;
const TORQUE_TOP_Y = NOSE_AXLE_Y * 0.63;
const TORQUE_BOTTOM_Y = 0.13;
const TORQUE_ARM = Math.hypot((TORQUE_TOP_Y - NOSE_AXLE_Y - TORQUE_BOTTOM_Y) / 2, 0.21);

type Point = [number, number, number];

function link(from: Point, to: Point, radius: number, tipRadius = radius) {
  const start = new THREE.Vector3(...from);
  const delta = new THREE.Vector3(...to).sub(start);
  const sides = Math.max(radius, tipRadius) < 0.07 ? 8 : 12;
  const tube = new THREE.CylinderGeometry(tipRadius, radius, delta.length(), sides);
  const middle = start.addScaledVector(delta, 0.5);
  return tube
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
    )
    .translate(middle.x, middle.y, middle.z);
}

type Section = [radius: number, offset: number, shade?: number];

function shade(geometry: THREE.BufferGeometry, levels: number[]) {
  const count = geometry.getAttribute('position').count;
  const color = new THREE.BufferAttribute(new Uint8Array(count * 4), 4, true);
  for (let i = 0; i < count; i++) {
    const value = levels[i % levels.length]!;
    color.setXYZW(i, value, value, value, 1);
  }
  return geometry.setAttribute('color', color);
}

function wheel(radius: number, width: number, main: boolean) {
  const revolve = (profile: Section[], segments = 24) => {
    const points = profile.map(([r, x]) => new THREE.Vector2(r * radius, x * width));
    return shade(
      new THREE.LatheGeometry(points, segments).rotateZ(-Math.PI / 2),
      profile.map(([, , light]) => light ?? 1),
    );
  };
  const shoulder: Section[] = [
    [0.46, -0.418, 0.25],
    [0.69, -0.5, 0.71],
    [0.82, -0.486, 0.96],
    [0.935, -0.41, 0.58],
    [0.984, -0.314, 0.82],
    [0.995, -0.23, 0.93],
    [0.975, -0.21, 0.08],
    [0.997, -0.19, 0.96],
    [1, -0.112, 0.96],
    [0.98, -0.094, 0.08],
    [1, -0.076, 0.96],
  ];
  const tire = revolve(
    [...shoulder, ...shoulder.toReversed().map(([r, x, light]): Section => [r, -x, light ?? 1])],
    32,
  );
  const brake: Section[] = main
    ? [
        [0.165, -0.62, 0.21],
        [0.283, -0.62, 0.17],
        [0.316, -0.581, 0.43],
        [0.318, -0.554, 0.085],
        [0.335, -0.39, 0.034],
      ]
    : [
        [0.17, -0.47, 0.32],
        [0.31, -0.36, 0.19],
      ];
  const hub: Section[] = main
    ? [
        [0.302, 0.304, 0.07],
        [0.285, 0.418, 0.46],
        [0.269, 0.453],
        [0.244, 0.453, 0.82],
        [0.238, 0.391, 0.014],
        [0.151, 0.391, 0.014],
        [0.147, 0.464, 0.92],
        [0.105, 0.468],
      ]
    : [
        [0.253, 0.28, 0.19],
        [0.191, 0.414, 0.68],
        [0.17, 0.46],
        [0.129, 0.461, 0.56],
      ];
  const rim = revolve([
    ...brake,
    [0.436, -0.461, 0.76],
    [0.493, -0.46, 0.92],
    [0.493, 0.454, 0.75],
    [0.471, 0.473],
    [0.429, 0.461],
    [0.394, 0.316, 0.71],
    [0.379, 0.304, 0.13],
    ...hub,
    [0.092, 0.437, 0.49],
    [0, 0.437, 0.88],
  ]);
  const alloy = [rim];
  if (main) {
    const marker = new THREE.BoxGeometry(width * 0.012, radius * 0.04, radius * 0.06).translate(
      width * 0.465,
      radius * 0.124,
      0,
    );
    const paint = shade(marker, [1]).getAttribute('color');
    for (let i = 0; i < paint.count; i++) paint.setXYZ(i, 0.88, 0.42, 0.08);
    alloy.push(marker);
    const wire = new THREE.PlaneGeometry(radius * 0.005, radius * 0.1)
      .rotateY(Math.PI / 2)
      .translate(width * 0.45, radius * 0.195, 0);
    for (const r of [0.178, 0.211]) {
      alloy.push(
        revolve([
          [r + 0.002, 0.447],
          [r - 0.002, 0.447],
        ]),
      );
    }
    for (let i = 0; i < 32; i++) {
      alloy.push(shade(wire.clone().rotateX((i * Math.PI) / 16), [0.73]));
    }
  }
  const fastener = revolve(
    [
      [0.034, 0.282, 0.36],
      [0.028, 0.349, 0.78],
      [0.013, 0.352, 0.32],
    ],
    6,
  ).translate(0, radius * 0.348, 0);
  const pin = link([width * 0.427, 0, 0], [width * 0.454, 0, 0], radius * 0.024);
  const count = main ? 18 : 12;
  for (let i = 0; i < count; i++) {
    alloy.push(fastener.clone().rotateX((i * Math.PI * 2) / count));
  }
  return {
    alloy: mergeGeometries([...alloy, shade(pin, [0.36])]),
    rubber: tire,
  };
}

const MAIN_PINS = {
  jack: [0.67, 0.18, 0.69],
  jackLug: [0, -1.95, 0.69],
  stay: [1.24, 0.2, -0.68],
  stayLug: [0, -1.8, 0],
  roof: -1.56 - MAIN_HINGE_Y,
} satisfies PinLayout;
const NOSE_PINS = {
  jack: [0.31, 0.34, -0.48],
  jackLug: [0.31, -2.2, 0],
  stay: [-0.31, 0.46, -0.76],
  stayLug: [-0.31, -2.35, 0],
  roof: -0.49 - NOSE_HINGE_Y,
} satisfies PinLayout;

interface PinLayout {
  jack: Point;
  jackLug: Point;
  stay: Point;
  stayLug: Point;
  roof: number;
}

function buildLeg(
  bag: DisposableBag,
  materials: { alloy: THREE.Material; chrome: THREE.Material; rubber: THREE.Material },
  main: boolean,
) {
  const leg = new THREE.Group();
  const radius = main ? 0.7 : NOSE_RADIUS;
  const width = main ? 0.53 : 0.39;
  const y = CONTACT_Y + radius - (main ? MAIN_HINGE_Y : NOSE_HINGE_Y);
  const rake = main ? MAIN_RAKE : 0;
  const strut = main ? 0.195 : 0.15;
  const along = (t: number): Point => [0, t * y, rake * t];
  const pins = main ? MAIN_PINS : NOSE_PINS;

  function batch(
    parent: THREE.Object3D,
    material: THREE.Material,
    parts: THREE.BufferGeometry[],
    name = '',
  ) {
    for (const part of parts) {
      part.deleteAttribute('uv');
      if (material.vertexColors && !part.hasAttribute('color')) shade(part, [1]);
    }
    const mesh = new THREE.Mesh(bag.track(mergeGeometries(parts)), material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const upper = [
    link(along(0), along(0.65), strut * 1.18, strut),
    link(along(0.27), along(0.31), strut * 1.32),
    link(along(0.552), along(0.59), strut * 1.22),
    link(along(0.6), along(0.645), strut * 1.16),
    link(along(0.645), along(0.661), strut * 1.13, strut * 0.93),
    shade(link(along(0.66), along(0.674), strut * 0.85), [0.085]),
    ...[pins.jackLug, pins.stayLug].map((pin) => link(along(pin[1] / y), pin, strut * 0.53)),
  ];
  const pipes = [-1, 1].map((side) => {
    const x = side * strut * 1.13;
    return link([x, y * 0.29, rake * 0.29], [x, y * 0.63, rake * 0.63], 0.016);
  });
  const chrome: THREE.BufferGeometry[] = [];
  if (main) {
    pipes.push(link(along(0.63), along(0.97), strut * 0.73));
    const shoulder = rake * 0.63 + 0.195;
    const elbow = rake * 0.765 + 0.585;
    for (const sign of [-1, 1]) {
      const knee: Point = [0.066 * sign, y * 0.765, elbow];
      upper.push(
        link([0.11 * sign, y * 0.63, shoulder], knee, 0.069, 0.047),
        link(knee, [0.12 * sign, y + 0.14, rake + 0.11], 0.046, 0.077),
      );
      for (const face of [-1, 1]) {
        const line = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sign * 0.15, y * 0.575, rake * 0.575 + face * 0.13),
          new THREE.Vector3(sign * 0.158, y * 0.65, rake * 0.65 + face * 0.43),
          new THREE.Vector3(sign * 0.14, y * 0.765, rake * 0.765 + face * 0.641),
          new THREE.Vector3(sign * 0.162, y * 0.818, rake * 0.818 + face * 0.51),
          new THREE.Vector3(sign * 0.16, y + 0.21, rake + face * 0.05),
        ]);
        upper.push(shade(new THREE.TubeGeometry(line, 10, 0.016, 5), [0.043]));
      }
    }
    const guide: Point = [0, y * 0.765, rake * 0.765 - 0.602];
    upper.push(
      link([0, y * 0.63, rake * 0.63 - 0.18], guide, 0.054, 0.04),
      link(guide, [0, y + 0.15, rake - 0.11], 0.039, 0.052),
    );
    for (const [h, z, r] of [
      [y * 0.63, shoulder, 0.076],
      [y * 0.765, elbow, 0.076],
      [guide[1], guide[2], 0.045],
    ] as const) {
      upper.push(link([-0.157, h, z], [0.157, h, z], r));
      pipes.push(link([-0.174, h, z], [0.174, h, z], r * 0.62));
    }
  } else {
    const steering = y * 0.59;
    const lamp = steering + 0.164;
    upper.push(
      link([-0.307, steering, -0.125], [0.307, steering, -0.125], 0.073),
      new THREE.BoxGeometry(0.413, 0.088, 0.071).translate(0, lamp, -0.163),
      link([0, lamp, -0.12], [0, lamp, -0.252], 0.094),
      shade(link([0, lamp, -0.248], [0, lamp, -0.26], 0.079), [0.095]),
    );
    pipes.push(link([0, lamp, -0.253], [0, lamp, -0.271], 0.068, 0.058));
    for (const lug of [pins.jackLug, pins.stayLug]) {
      const x = lug[0] * 0.88;
      upper.push(
        link(lug, [x, steering, -0.125], 0.046),
        link([x, steering, -0.125], [x, steering, -0.227], 0.063),
      );
      pipes.push(link([x, steering, -0.224], [x, steering, -0.241], 0.051));
    }
    chrome.push(link(along(-0.37), along(-0.03), strut * 0.7));
    const arm = batch(
      leg,
      materials.alloy,
      [
        link([-0.085, 0, 0], [-0.045, TORQUE_ARM, 0], 0.039),
        link([0.085, 0, 0], [0.045, TORQUE_ARM, 0], 0.039),
        link([-0.12, 0, 0], [0.12, 0, 0], 0.059),
      ],
      'TorqueTop',
    );
    arm.position.set(0, TORQUE_TOP_Y, 0.115);
    batch(
      leg,
      materials.alloy,
      [
        link([-0.08, 0, 0], [-0.06, TORQUE_ARM, 0], 0.035),
        link([0.08, 0, 0], [0.06, TORQUE_ARM, 0], 0.035),
        link([-0.12, TORQUE_ARM, 0], [0.12, TORQUE_ARM, 0], 0.056),
        shade(link([-0.134, TORQUE_ARM, 0], [0.134, TORQUE_ARM, 0], 0.032), [0.29]),
        link([-0.12, 0, 0], [0.12, 0, 0], 0.059),
      ],
      'TorqueBottom',
    );
  }
  batch(leg, materials.alloy, upper);
  batch(leg, materials.chrome, pipes);

  const fixed = new THREE.Group();
  fixed.name = 'Trunnion';
  leg.add(fixed);
  const bearing: Point = main ? [0, 0, 0.44] : [0.39, 0, 0];
  const other: Point = [-bearing[0], 0, -bearing[2]];
  batch(fixed, materials.alloy, [
    link(bearing, other, strut * 0.75),
    ...[bearing, other, pins.stay, pins.jack].flatMap(([x, h, z]) => [
      link([x, h, z], [x, pins.roof, z], 0.09, 0.13),
      link([x, pins.roof - 0.045, z], [x, pins.roof, z], 0.17),
    ]),
  ]);
  const eye = (height: number) => new THREE.SphereGeometry(0.092, 8, 6).translate(0, height, 0);
  const barrel =
    new THREE.Vector3(...pins.jack).distanceTo(new THREE.Vector3(...pins.jackLug)) * 0.54;
  const jack = batch(
    fixed,
    materials.alloy,
    [
      link([0, 0, 0], [0, barrel, 0], 0.083),
      link([0, barrel - 0.08, 0], [0, barrel, 0], 0.102),
      eye(0),
    ],
    'Jack',
  );
  jack.position.set(...pins.jack);
  batch(jack, materials.chrome, [link([0, -barrel, 0], [0, 0, 0], 0.048), eye(0)], 'Ram');

  const span = new THREE.Vector3(...pins.stay).distanceTo(new THREE.Vector3(...pins.stayLug));
  const arm = Math.hypot(span / 2, 0.09);
  const upperArm = batch(
    fixed,
    materials.alloy,
    [link([0, 0, 0], [0, arm, 0], 0.073, 0.053), eye(0), eye(arm)],
    'UpperStay',
  );
  upperArm.position.set(...pins.stay);
  batch(fixed, materials.alloy, [link([0, 0, 0], [0, arm, 0], 0.062), eye(arm)], 'LowerStay');

  const bogie = new THREE.Group();
  bogie.name = 'Truck';
  bogie.position.set(...along(1));
  leg.add(bogie);
  const cuff = main ? 0.29 : 0.445;
  const alloy: THREE.BufferGeometry[] = [
    link([0, -0.07, 0], [0, cuff - 0.1, 0], strut),
    link([0, cuff - 0.1, 0], [0, cuff, 0], strut, strut * 0.83),
    shade(link([0, cuff, 0], [0, cuff + 0.03, 0], strut * 0.81), [0.18]),
  ];
  const rubber: THREE.BufferGeometry[] = [];
  const axlePitch = 1.55;
  if (main) {
    alloy.push(link([0, 0, -axlePitch], [0, 0, axlePitch], 0.185));
    for (const side of [-1, 1]) {
      rubber.push(shade(link([side * 0.14, 0.255, 0], [side * 0.43, 0.16, 0], 0.018), [0.54]));
      for (const end of [-1, 1]) {
        const hose = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.14, 0.09, 0),
          new THREE.Vector3(side * 0.23, 0.39, end * 0.32),
          new THREE.Vector3(side * 0.29, 0.27, end * 1.22),
          new THREE.Vector3(side * 0.4, 0.16, end * axlePitch),
        ]);
        rubber.push(shade(new THREE.TubeGeometry(hose, 8, 0.018, 6), [0.54]));
      }
    }
  } else {
    for (const x of [-0.103, 0.103]) {
      alloy.push(link([x, 0.04, -0.04], [x, -0.035, -0.219], 0.049, 0.037));
    }
    chrome.push(link([-0.13, -0.035, -0.219], [0.13, -0.035, -0.219], 0.025));
    alloy.push(
      shade(new THREE.BoxGeometry(0.103, 0.253, 0.02).translate(0, 0.195, -0.145), [0.12]),
    );
  }
  const parts = wheel(radius, width, main);
  for (const z of main ? [-axlePitch, 0, axlePitch] : [0]) {
    const spacing = main ? (z === 0 ? 1.47 : 1.4) : 0.75;
    const half = spacing / 2;
    const neck = main ? 0.23 : 0.177;
    alloy.push(
      link([-half, 0, z], [half, 0, z], strut * 0.65),
      link([-neck, 0, z], [neck, 0, z], strut * (main ? 1.05 : 0.76)),
    );
    for (const x of [-half, half]) {
      const mount = (part: THREE.BufferGeometry, clock = 0) => {
        const geometry = part.clone();
        if (clock) geometry.rotateX(clock);
        if (x < 0) geometry.rotateY(Math.PI);
        return geometry.translate(x, 0, z);
      };
      rubber.push(mount(parts.rubber));
      alloy.push(mount(parts.alloy, main ? z * 2.6 + Math.sign(x) : 0));
    }
  }

  batch(bogie, materials.alloy, alloy);
  if (chrome.length) batch(bogie, materials.chrome, chrome);
  batch(bogie, materials.rubber, rubber);
  return leg;
}

const axisY = new THREE.Vector3(0, 1, 0);

export function bindGearLeg(leg: THREE.Object3D): (retracted: number) => void {
  const main = leg.name !== LANDING_GEAR_NAMES.nose;
  const side = leg.name === LANDING_GEAR_NAMES.right ? -1 : 1;
  const pins = main ? MAIN_PINS : NOSE_PINS;
  const fixed = leg.getObjectByName('Trunnion')!;
  fixed.scale.x = side;
  const bogie = leg.getObjectByName('Truck')!;
  const torqueTop = leg.getObjectByName('TorqueTop');
  const torqueBottom = leg.getObjectByName('TorqueBottom');
  const jack = fixed.getObjectByName('Jack')!;
  const ram = jack.getObjectByName('Ram')!;
  const upper = fixed.getObjectByName('UpperStay')!;
  const lower = fixed.getObjectByName('LowerStay')!;
  const armSq =
    upper.position.distanceToSquared(new THREE.Vector3(...pins.stayLug)) / 4 + 0.09 ** 2;
  const delta = new THREE.Vector3();
  const bend = new THREE.Vector3();
  const movingPin = (p: Point) => {
    delta.set(...p).applyQuaternion(leg.quaternion);
    delta.x *= side;
    return delta;
  };
  const aim = (obj: THREE.Object3D) => obj.quaternion.setFromUnitVectors(axisY, delta.normalize());

  let last: number | undefined;
  return (retracted) => {
    if (last === retracted) return;
    last = retracted;
    const angle = retracted * LANDING_GEAR_RETRACT_RAD;
    if (main) {
      leg.rotation.z = side * angle;
      bogie.rotation.x = Math.sin(Math.PI * retracted) * THREE.MathUtils.degToRad(5);
    } else {
      leg.rotation.x = angle;
      bogie.position.y = NOSE_AXLE_Y + NOSE_STROKE * retracted;
      if (torqueTop && torqueBottom) {
        torqueBottom.position.set(0, bogie.position.y + TORQUE_BOTTOM_Y, torqueTop.position.z);
        const gap = torqueTop.position.y - torqueBottom.position.y;
        const fold = Math.acos(gap / (2 * TORQUE_ARM));
        torqueTop.rotation.x = Math.PI - fold;
        torqueBottom.rotation.x = fold;
      }
    }
    fixed.quaternion.copy(leg.quaternion).invert();

    movingPin(pins.jackLug).sub(jack.position);
    ram.position.y = delta.length();
    aim(jack);

    movingPin(pins.stayLug).sub(upper.position);
    const { x, y, z } = delta;
    if (main) bend.set(x * z, y * z, -(x * x + y * y));
    else bend.set(0, z, -y);
    bend.setLength(Math.sqrt(Math.max(0, armSq - delta.lengthSq() / 4)));
    lower.position.copy(upper.position).addScaledVector(delta, 0.5).add(bend);
    delta.copy(lower.position).sub(upper.position);
    aim(upper);
    movingPin(pins.stayLug).sub(lower.position);
    aim(lower);
  };
}

export function createAirbusLandingGear(bag: DisposableBag): THREE.Group {
  const finish = (name: string, color: number, metalness: number, roughness: number) =>
    bag.track(new THREE.MeshStandardMaterial({ name, color, metalness, roughness }));
  const materials = {
    alloy: finish('GearAlloy', 0xbfc6c8, 0.32, 0.4),
    chrome: finish('GearPiston', 0xdbe1e4, 0.78, 0.2),
    rubber: finish('GearRubber', 0x343539, 0.01, 0.75),
  };
  materials.alloy.vertexColors = true;
  materials.rubber.vertexColors = true;
  const root = new THREE.Group();
  root.name = 'LandingGear';
  const nose = buildLeg(bag, materials, false);
  const left = buildLeg(bag, materials, true);
  const right = left.clone();
  nose.name = LANDING_GEAR_NAMES.nose;
  left.name = LANDING_GEAR_NAMES.left;
  right.name = LANDING_GEAR_NAMES.right;
  nose.position.set(0, NOSE_HINGE_Y, NOSE_Z);
  left.position.set(-TRACK / 2, MAIN_HINGE_Y, NOSE_Z + WHEELBASE - MAIN_RAKE);
  right.position.set(TRACK / 2, MAIN_HINGE_Y, left.position.z);
  for (const leg of [nose, left, right]) {
    bindGearLeg(leg)(1);
    leg.visible = false;
  }
  root.add(nose, left, right);
  bag.add(() => root.removeFromParent());
  return root;
}
