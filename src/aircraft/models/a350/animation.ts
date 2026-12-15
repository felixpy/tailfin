import * as THREE from 'three/webgpu';
import type { AircraftRigUpdateInput } from '../../runtime';
import { bindNavigationLights } from '../../navigation-lights';
import { LANDING_GEAR_NAMES, LANDING_GEAR_RETRACT_RAD } from './gear';

export function bindAirbusControls(root: THREE.Object3D) {
  const lights = bindNavigationLights(root);
  const rotors: THREE.Object3D[] = [];
  const surfaces: { part: THREE.Object3D; axis: THREE.Vector3 }[] = [];
  const gearLegs: { part: THREE.Object3D; axis: 'x' | 'z'; sign: number }[] = [];
  let propAngleRad = 0;

  root.traverse((obj) => {
    if (obj.name.startsWith('Rotor_')) rotors.push(obj);
    if (obj.name === LANDING_GEAR_NAMES.nose) gearLegs.push({ part: obj, axis: 'x', sign: 1 });
    else if (obj.name === LANDING_GEAR_NAMES.left) gearLegs.push({ part: obj, axis: 'z', sign: 1 });
    else if (obj.name === LANDING_GEAR_NAMES.right)
      gearLegs.push({ part: obj, axis: 'z', sign: -1 });
    if (Array.isArray(obj.userData['hinge']))
      surfaces.push({
        part: obj,
        axis: new THREE.Vector3().fromArray(obj.userData['hinge']).normalize(),
      });
  });
  return function update(input: AircraftRigUpdateInput) {
    lights(input);
    const {
      rpm,
      dt,
      flapsActual,
      aileronDeflection,
      elevatorDeflection,
      rudderDeflection,
      gearActual,
    } = input;
    propAngleRad = (propAngleRad + (rpm / 60) * Math.PI * 2 * dt) % (Math.PI * 2);
    for (const rotor of rotors) rotor.rotation.z = propAngleRad;
    const gear = THREE.MathUtils.smoothstep(gearActual, 0, 1);
    const retract = (1 - gear) * LANDING_GEAR_RETRACT_RAD;
    for (const leg of gearLegs) {
      if (leg.axis === 'x') leg.part.rotation.x = retract;
      else leg.part.rotation.z = leg.sign * retract;
      leg.part.visible = gear > 0;
    }
    for (const { part, axis } of surfaces) {
      const direction = Math.sign(axis.x);
      const angle = part.name.startsWith('JetFlap')
        ? flapsActual * 0.48 * direction
        : part.name.startsWith('JetRoll')
          ? -aileronDeflection * 0.26
          : part.name.startsWith('JetPitch')
            ? -direction * elevatorDeflection * 0.27
            : -rudderDeflection * 0.29;
      part.quaternion.setFromAxisAngle(axis, angle);
    }
  };
}
