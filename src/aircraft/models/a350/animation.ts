import * as THREE from 'three/webgpu';
import type { AircraftRigUpdateInput } from '../../runtime';
import { bindNavigationLights } from '../../navigation-lights';

/**
 * The A350-1000 model carries its own control clips. Each clip's glTF extras state its control:
 * `scrubbed` maps the value range linearly onto the clip, `timed` maps 0..1 onto the clip,
 * `continuous` loops once per turn. Clip and sign conventions (all from the model):
 * aileron +1 roll right, elevator +1 nose up, rudder +1 nose right, flaps 0 up..1 full,
 * gear 0 retracted..1 down and locked, gear_compression 0 = strut fully extended (airborne).
 */
interface Control {
  readonly family: string;
  readonly kind: 'scrubbed' | 'timed' | 'continuous' | 'looped';
  readonly range: readonly [number, number];
  readonly rest: number;
}

interface Channel {
  readonly action: THREE.AnimationAction;
  readonly control: Control;
  readonly duration: number;
}

export const A350_CLIPS = [
  'aileron',
  'elevator',
  'rudder',
  'flaps',
  'gear',
  'fan_spin.1',
  'fan_spin.3',
] as const;

function controlOf(clip: THREE.AnimationClip): Control | undefined {
  const extras = (clip.userData as { control?: Control } | undefined)?.control;
  return extras && Array.isArray(extras.range) ? extras : undefined;
}

/** Place a clip at the fraction its control value represents, never wrapping the final key. */
function seek(channel: Channel, value: number) {
  const { control, duration, action } = channel;
  const [lo, hi] = control.range;
  const t = THREE.MathUtils.clamp((value - lo) / (hi - lo), 0, 1);
  action.time = Math.min(t * duration, duration - 1e-4);
}

export function bindAirbusControls(root: THREE.Object3D) {
  const lights = bindNavigationLights(root);
  const mixer = new THREE.AnimationMixer(root);
  const channels = new Map<string, Channel>();
  for (const clip of root.animations) {
    const control = controlOf(clip);
    if (!control) continue;
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    action.paused = true;
    const channel = { action, control, duration: clip.duration };
    channels.set(clip.name, channel);
    seek(channel, control.family === 'gear_compression' ? 0 : control.rest);
  }
  mixer.update(0);
  let fanTurns = 0;
  return function update(input: AircraftRigUpdateInput) {
    lights(input);
    const { rpm, dt, flapsActual, aileronDeflection, elevatorDeflection, rudderDeflection } = input;
    fanTurns = (fanTurns + (rpm / 60) * dt) % 1;
    for (const [name, channel] of channels) {
      switch (channel.control.family) {
        case 'aileron':
          seek(channel, aileronDeflection);
          break;
        case 'elevator':
          seek(channel, elevatorDeflection);
          break;
        case 'rudder':
          seek(channel, rudderDeflection);
          break;
        case 'flaps':
          seek(channel, flapsActual);
          break;
        case 'gear':
          seek(channel, input.gearActual);
          break;
        case 'fan_spin':
          seek(channel, name.endsWith('.3') ? (fanTurns + 0.37) % 1 : fanTurns);
          break;
        default:
          break;
      }
    }
    mixer.update(0);
  };
}
