import * as T from 'three/webgpu';
import { fixture, turn } from './capsule-model-skin';
import { type Parts, type V, dark, gun, shadow, zinc } from './room-parts';
import { anodized, carbon, cast, ceramic, hardChrome } from './elevator-model-yard';

function clevis(p: Parts, tie: boolean) {
  const radius = tie ? 0.044 : 0.056;
  const face = tie ? 0.03 : 0.036;
  const shoulder = face + 0.018;
  const pin = (x: number): V => [x, 0, 0];
  const cheek = new T.Shape();
  const foot = tie ? -0.102 : -0.118;
  cheek.moveTo(-1.34 * radius, foot);
  cheek.lineTo(-radius, -0.024);
  cheek.absarc(0, 0, radius, Math.PI, 0, true);
  cheek.lineTo(1.34 * radius, foot);
  cheek.closePath();
  for (const s of [-1, 1]) {
    const ear = new T.ExtrudeGeometry(cheek, {
      depth: 0.013,
      bevelSegments: 1,
      bevelSize: 0.0025,
      bevelThickness: 0.0025,
      curveSegments: 16,
    });
    p.add(cast, ear.rotateY(Math.PI / 2).translate(s * (face + 0.009) - 0.0065, 0, 0));
    const at = (dist: number) => pin(s * (shoulder + dist));
    p.rod(carbon, at(-0.001), at(0.004), radius * 0.818, 32);
    p.rod(hardChrome, at(0.003), at(0.009), radius * 0.685, 32);
    p.rod(dark, at(0.008), at(0.011), radius * 0.514, 28);
    p.rod(anodized, at(0.01), at(0.019), radius * 0.449, 6);
    p.rod(shadow, at(0.018), at(0.02), radius * 0.196, 6);
  }
  p.rod(gun, pin(-shoulder), pin(shoulder), radius * 0.32, 28);
  p.rod(anodized, pin(-face), pin(face), radius * 0.745, 32);
  const eye = face - 0.005;
  p.rod(gun, pin(-eye), pin(eye), radius * 1.033, 40);
}

export const bracePin = 0.264;
export const damperPin = 0.224;
export const damperOffset = 0.11;

export function arm(p: Parts, pivot: V, angle: number, length: number) {
  const tube = fixture(p, pivot, angle);
  clevis(tube, false);
  turn(
    tube,
    gun,
    [
      [0.038, 0.029],
      [0.069, 0.029],
      [0.077, 0.049],
      [0.085, 0.062],
      [0.09, 0.068],
      [0.103, 0.068],
      [0.106, 0.064],
      [0.106, 0.054],
    ],
    36,
  );
  turn(
    tube,
    anodized,
    [
      [0.104, 0.066],
      [0.113, 0.066],
      [0.117, 0.064],
      [0.117, 0.058],
    ],
    36,
  );
  turn(
    tube,
    ceramic,
    [
      [0.107, 0.061],
      [0.138, 0.061],
      [0.148, 0.063],
      [0.19, 0.063],
      [0.21, 0.071],
      [length - 0.065, 0.071],
    ],
    36,
  );
  turn(
    tube,
    zinc,
    [
      [0.2, 0.065],
      [0.204, 0.076],
      [0.208, 0.079],
      [0.22, 0.079],
      [0.224, 0.073],
    ],
    36,
  );
  tube.rod(cast, [0, 0.221, 0], [0, length, 0], 0.074, 36);
}

export function damper(p: Parts, pivot: V, m: number, d: number) {
  clevis(fixture(p, pivot, Math.atan2(d * damperOffset, m * damperPin)), true);
  const stem = fixture(p, pivot, m > 0 ? 0 : Math.PI);
  const q = (height: number): V => [0, height, 0];
  turn(
    stem,
    gun,
    [
      [0.03, 0.023],
      [0.054, 0.023],
      [0.063, 0.036],
      [0.066, 0.038],
      [0.079, 0.038],
      [0.082, 0.036],
      [0.082, 0.025],
    ],
    32,
  );
  stem.rod(carbon, q(0.08), q(0.087), 0.033, 28);
  stem.rod(zinc, q(0.085), q(0.095), 0.035, 32);
  stem.rod(hardChrome, q(0.08), q(0.235), 0.03, 32);
  stem.rod(carbon, q(0.184), q(0.199), 0.041, 32);
  stem.rod(gun, q(0.191), q(0.237), 0.06, 32);
  stem.rod(anodized, q(0.207), q(0.218), 0.062, 32);
  stem.rod(cast, q(0.234), q(0.64 - damperPin), 0.055, 32);
}
