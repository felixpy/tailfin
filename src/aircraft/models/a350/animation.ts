import type * as THREE from 'three/webgpu';
import { bindGearLeg, LANDING_GEAR_NAMES } from './gear';
import { bindJetControls } from '../../jet-controls';

const legNames = new Set<string>(Object.values(LANDING_GEAR_NAMES));

export function bindAirbusControls(root: THREE.Object3D) {
  return bindJetControls(root, (obj) => (legNames.has(obj.name) ? bindGearLeg(obj) : undefined));
}
