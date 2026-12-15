import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createAircraftRig } from '@/aircraft/aircraft-rig';
import {
  createAirbusLandingGear,
  LANDING_GEAR_NAMES,
  LANDING_GEAR_RETRACT_RAD,
} from '@/aircraft/models/a350/gear';
import type { AircraftRigUpdateInput } from '@/aircraft/runtime';
import { DisposableBag } from '@engine/core/disposable';

const input: AircraftRigUpdateInput = {
  dt: 0.01,
  elapsed: 0,
  weather: 'golden-cumulus',
  cameraMode: 'chase',
  rpm: 2100,
  throttle: 0.8,
  flapsActual: 1,
  aileronDeflection: 0.4,
  elevatorDeflection: 0.2,
  rudderDeflection: -0.13,
  gearActual: 1,
};
function part(name: string) {
  const node = new THREE.Group();
  node.name = name;
  return node;
}

describe('visual aircraft rig', () => {
  it('selects controls by aircraft ID, even if both model conventions appear in one scene', () => {
    const rig = createAircraftRig();
    const root = new THREE.Group();
    const jetFlap = part('JetFlapL1');
    jetFlap.userData['hinge'] = [-1, 0, 0];
    const rotor = part('Rotor_L');
    const prop = part('Prop_Hub');
    const flap = part('Flap_L');
    root.add(rotor, jetFlap, prop, flap);
    rig.attach(root, 'a350-1000');
    rig.updateArticulated(input);
    expect(rotor.rotation.z).not.toBe(0);
    expect(jetFlap.rotation.x).toBeCloseTo(0.48);
    expect(prop.rotation.z).toBe(0);
    expect(flap.rotation.x).toBe(0);
    const angle = rotor.rotation.z;
    rig.attach(root, 'sr22t');
    rig.updateArticulated(input);
    expect(rotor.rotation.z).toBe(angle);
    expect(prop.rotation.z).not.toBe(0);
    expect(flap.rotation.x).toBeCloseTo(-0.56);
    rig.dispose();
  });

  it('restores the original neutral pose and light intensity across cached reselections', () => {
    const rig = createAircraftRig();
    const root = part('Cirrus');
    const aileron = part('Aileron_L');
    aileron.rotation.x = 0.06;
    const lamp = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ name: 'Mat_NavWhite', emissiveIntensity: 1 }),
    );
    root.add(aileron, lamp);
    for (let n = 0; n < 5; n++) {
      rig.attach(root, 'sr22t');
      rig.updateArticulated(input);
      expect(aileron.rotation.x).toBeCloseTo(0.06 - 0.4 * 0.34);
      expect(lamp.material.emissiveIntensity).toBeCloseTo(4.8);
      rig.attach(new THREE.Group(), 'a350-1000');
    }
    rig.dispose();
    lamp.geometry.dispose();
    lamp.material.dispose();
  });

  it('resolves pilot anchors in aircraft-local space, clears missing anchors and stops on dispose', () => {
    const rig = createAircraftRig();
    const root = part('model');
    const cockpit = part('cockpit');
    const eye = part('Pilot_Eye_Anchor');
    root.position.set(30, 100, 200);
    root.rotation.y = 0.4;
    cockpit.position.set(-1, 0, 1);
    eye.position.set(0.5, 2, -4);
    cockpit.add(eye);
    root.add(cockpit);
    rig.attach(root, 'sr22t');
    expect(rig.pilotEyeLocal.distanceTo(new THREE.Vector3(-0.5, 2, -3))).toBeLessThan(1e-10);
    const position = new THREE.Vector3(10, 20, -10);
    const orientation = new THREE.Quaternion();
    rig.syncTransform(position, orientation);
    expect(root.position.equals(position)).toBe(true);
    expect(root.quaternion.equals(orientation)).toBe(true);
    const external = new THREE.Group();
    rig.attach(external, 'a350-1000');
    expect(rig.pilotEyeLocal.length()).toBe(0);
    rig.dispose();
    rig.syncTransform(position, orientation);
    rig.updateArticulated(input);
    expect(external.position.length()).toBe(0);
  });

  it('sets the A350-1000 twin nose wheels and both six-wheel bogies on one contact plane', () => {
    const bag = new DisposableBag();
    const gear = createAirbusLandingGear(bag);
    const rig = createAircraftRig();
    rig.attach(gear, 'a350-1000');
    rig.updateArticulated(input);
    gear.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    function contact(x: number, z: number) {
      ray.ray.origin.set(x, -10, z);
      return ray.intersectObject(gear)[0]?.point.y;
    }
    const noseZ = gear.getObjectByName(LANDING_GEAR_NAMES.nose)!.position.z;
    const plane = contact(-0.375, noseZ)!;
    expect(plane).toBeLessThan(-5);
    expect(contact(0.375, noseZ)).toBeCloseTo(plane);
    for (const centerX of [-10.73 / 2, 10.73 / 2]) {
      for (const offset of [-1.55, 0, 1.55]) {
        const axleZ = noseZ + 32.48 + offset;
        expect(contact(centerX - 0.7, axleZ)).toBeCloseTo(plane);
        expect(contact(centerX + 0.7, axleZ)).toBeCloseTo(plane);
      }
    }
    rig.dispose();
    bag.dispose();
  });

  it('retracts the A350 legs inward and retraces the same pose after reversing', () => {
    const bag = new DisposableBag();
    const gear = createAirbusLandingGear(bag);
    expect(gear.children).toHaveLength(3);
    for (const name of Object.values(LANDING_GEAR_NAMES))
      expect(gear.getObjectByName(name)).toBeDefined();

    const rig = createAircraftRig();
    rig.attach(gear, 'a350-1000');
    rig.updateArticulated({ ...input, gearActual: 0 });
    const nose = gear.getObjectByName(LANDING_GEAR_NAMES.nose)!;
    const left = gear.getObjectByName(LANDING_GEAR_NAMES.left)!;
    const right = gear.getObjectByName(LANDING_GEAR_NAMES.right)!;
    expect(nose.rotation.x).toBeCloseTo(LANDING_GEAR_RETRACT_RAD);
    expect(left.rotation.z).toBeCloseTo(LANDING_GEAR_RETRACT_RAD);
    expect(right.rotation.z).toBeCloseTo(-LANDING_GEAR_RETRACT_RAD);
    expect(nose.visible).toBe(false);
    const bounds = new THREE.Box3();
    for (const leg of [left, right, nose])
      expect(bounds.setFromObject(leg, true).min.y).toBeGreaterThan(-3);

    rig.updateArticulated({ ...input, gearActual: 0.5 });
    const midway = left.rotation.z;
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(LANDING_GEAR_RETRACT_RAD);
    expect(right.rotation.z).toBeCloseTo(-midway);
    expect(left.visible && right.visible && nose.visible).toBe(true);
    rig.updateArticulated({ ...input, gearActual: 0.6 });
    expect(left.rotation.z).toBeLessThan(midway);
    rig.updateArticulated({ ...input, gearActual: 0.5 });
    expect(left.rotation.z).toBeCloseTo(midway);

    rig.updateArticulated({ ...input, gearActual: 1 });
    expect(nose.rotation.x).toBeCloseTo(0);
    expect(left.rotation.z).toBeCloseTo(0);
    expect(right.rotation.z).toBeCloseTo(0);
    expect(nose.visible).toBe(true);
    rig.dispose();
    bag.dispose();
  });

  it('releases shared landing gear buffers once and detaches them before airframe cleanup', () => {
    const bag = new DisposableBag();
    const gear = createAirbusLandingGear(bag);
    part('Airframe').add(gear);
    const buffers = new Set<THREE.BufferGeometry>();
    let meshes = 0;
    gear.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        meshes++;
        buffers.add(node.geometry as THREE.BufferGeometry);
      }
    });
    expect(buffers.size).toBeLessThan(meshes);
    const disposed: THREE.BufferGeometry[] = [];
    for (const geometry of buffers)
      geometry.addEventListener('dispose', () => disposed.push(geometry));
    bag.dispose();
    expect(gear.parent).toBeNull();
    expect(disposed).toHaveLength(buffers.size);
    expect(new Set(disposed)).toEqual(buffers);
  });
});
