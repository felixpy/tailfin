import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DisposableBag } from '@engine/core/disposable';

export const LANDING_GEAR_NAMES = {
  nose: 'LandingGear_Nose',
  left: 'LandingGear_Main_L',
  right: 'LandingGear_Main_R',
} as const;

export const LANDING_GEAR_RETRACT_RAD = THREE.MathUtils.degToRad(97);

// A350-1000 AC 2-2-0, fig. 002-C01. Stations run aft from the radome in widebody_mesh.py.
const NOSE_Z = 5.43 - 36.895;
const WHEELBASE = 32.48;
const TRACK = 10.73;
const MAIN_RAKE = 0.66;
const HINGE_Y = -1.55;
const CONTACT_Y = -6.22;

type Point = [number, number, number];

function link(from: Point, to: Point, radius: number, tipRadius = radius) {
  const start = new THREE.Vector3(...from);
  const delta = new THREE.Vector3(...to).sub(start);
  const tube = new THREE.CylinderGeometry(tipRadius, radius, delta.length(), 12);
  const middle = start.addScaledVector(delta, 0.5);
  return tube
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
    )
    .translate(middle.x, middle.y, middle.z);
}

function revolved(profile: [number, number][], radius: number, width: number) {
  const points = profile.map(([r, x]) => new THREE.Vector2(r * radius, x * width));
  return new THREE.LatheGeometry(points, 24).rotateZ(-Math.PI / 2);
}

function buildLeg(
  bag: DisposableBag,
  materials: { alloy: THREE.Material; chrome: THREE.Material; rubber: THREE.Material },
  main: boolean,
) {
  const leg = new THREE.Group();
  const radius = main ? 0.7 : 0.53;
  const width = main ? 0.53 : 0.39;
  const y = CONTACT_Y + radius - HINGE_Y;
  const rake = main ? MAIN_RAKE : 0;
  const strut = main ? 0.22 : 0.15;
  const along = (t: number): Point => [0, t * y, rake * t];
  const alloy: THREE.BufferGeometry[] = [
    link(along(0), along(0.72), strut * 1.18, strut),
    link(along(0.27), along(0.31), strut * 1.32),
    link(along(0.56), along(0.61), strut * 1.24),
    link(along(0.67), along(0.73), strut * 1.2),
    link(along(0.93), along(1), strut),
  ];
  const chrome = [link(along(0.72), along(0.94), strut * 0.68)];
  const rubber: THREE.BufferGeometry[] = [link(along(0.725), along(0.75), strut * 0.91)];

  for (const side of [-1, 1]) {
    const upper: Point = [side * strut, 0, main ? -1.65 : -1.28];
    const knee: Point = [side * strut * 0.7, y * 0.8, rake - strut * 2.7];
    const pipeX = side * strut;
    chrome.push(link([pipeX, y * 0.21, rake * 0.21], [pipeX, y * 0.68, rake * 0.68], 0.024));
    alloy.push(
      link(upper, along(0.62), strut * 0.28, strut * 0.4),
      link(along(0.69), knee, strut * 0.25),
      link(knee, along(0.97), strut * 0.2),
    );
  }

  const axlePitch = 1.55;
  if (main) alloy.push(link([0, y, rake - axlePitch], [0, y, rake + axlePitch], 0.185));
  const tire = revolved(
    [
      [0.43, -0.42],
      [0.69, -0.5],
      [0.84, -0.47],
      [0.96, -0.37],
      [1, -0.24],
      [1, 0.24],
      [0.96, 0.37],
      [0.84, 0.47],
      [0.69, 0.5],
      [0.43, 0.42],
    ],
    radius,
    width,
  );
  const rim = revolved(
    [
      [0, -0.49],
      [0.16, -0.49],
      [0.17, -0.31],
      [0.33, -0.31],
      [0.37, -0.47],
      [0.46, -0.47],
      [0.46, 0.47],
      [0.37, 0.47],
      [0.33, 0.31],
      [0.17, 0.31],
      [0.16, 0.49],
      [0, 0.49],
    ],
    radius,
    width,
  );
  const lug = new THREE.CylinderGeometry(radius * 0.042, radius * 0.042, width * 0.09, 6).rotateZ(
    Math.PI / 2,
  );
  for (const offset of main ? [-axlePitch, 0, axlePitch] : [0]) {
    const z = rake + offset;
    const spacing = main ? (offset === 0 ? 1.47 : 1.4) : 0.75;
    const half = spacing / 2;
    alloy.push(link([-half, y, z], [half, y, z], strut * 0.65));
    for (const x of [-half, half]) {
      rubber.push(tire.clone().translate(x, y, z));
      alloy.push(rim.clone().translate(x, y, z));
      const face = x + Math.sign(x) * width * 0.34;
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        chrome.push(
          lug
            .clone()
            .translate(
              face,
              y + Math.cos(angle) * radius * 0.255,
              z + Math.sin(angle) * radius * 0.255,
            ),
        );
      }
    }
  }

  // Only the merged buffers reach the GPU. The two main legs share those buffers.
  function batch(parts: THREE.BufferGeometry[], material: THREE.Material) {
    const mesh = new THREE.Mesh(bag.track(mergeGeometries(parts)), material);
    mesh.castShadow = mesh.receiveShadow = true;
    leg.add(mesh);
  }
  batch(alloy, materials.alloy);
  batch(chrome, materials.chrome);
  batch(rubber, materials.rubber);
  return leg;
}

export function createAirbusLandingGear(bag: DisposableBag): THREE.Group {
  const finish = (name: string, color: number, metalness: number, roughness: number) =>
    bag.track(new THREE.MeshStandardMaterial({ name, color, metalness, roughness }));
  const materials = {
    alloy: finish('GearAlloy', 0xc1c7c9, 0.46, 0.39),
    chrome: finish('GearPiston', 0xe4e9ee, 0.88, 0.17),
    rubber: finish('GearRubber', 0x282a30, 0.02, 0.81),
  };
  const root = new THREE.Group();
  root.name = 'LandingGear';
  const nose = buildLeg(bag, materials, false);
  const left = buildLeg(bag, materials, true);
  const right = left.clone();
  nose.name = LANDING_GEAR_NAMES.nose;
  left.name = LANDING_GEAR_NAMES.left;
  right.name = LANDING_GEAR_NAMES.right;
  nose.position.set(0, HINGE_Y, NOSE_Z);
  left.position.set(-TRACK / 2, HINGE_Y, NOSE_Z + WHEELBASE - MAIN_RAKE);
  right.position.set(TRACK / 2, HINGE_Y, left.position.z);
  nose.rotation.x = left.rotation.z = LANDING_GEAR_RETRACT_RAD;
  right.rotation.z = -LANDING_GEAR_RETRACT_RAD;
  nose.visible = left.visible = right.visible = false;
  root.add(nose, left, right);
  // Detach before the GLB loader traverses the airframe to dispose its own assets.
  bag.add(() => root.removeFromParent());
  return root;
}
