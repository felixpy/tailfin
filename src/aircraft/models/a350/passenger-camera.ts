import {
  MathUtils,
  Quaternion,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from 'three/webgpu';

export const portZ = 21.75 - 36.895;
export const portY = 0.69;
export const duration = 20;
const { clamp, lerp, smoothstep } = MathUtils;

const path = [
  [0, 2.5, portY + 0.043, portZ - 0.166, 0.379, -0.109, 58, 8],
  [1.45, 2.525, portY + 0.034, portZ - 0.179, 0.447, -0.096, 55, 11],
  [3.4, 2.734, portY + 0.018, portZ - 0.097, 0.537, -0.082, 50, 18],
  [4.51, 2.889, portY + 0.004, portZ - 0.018, 0.591, -0.058, 48, 23],
  [5.1, 3.063, portY + 0.03, portZ + 0.091, 0.611, -0.061, 48, 26],
  [6.35, 4.708, 1.374, -13.016, 0.67, -0.156, 51, 25],
  [8.1, 10.774, 3.733, -10.874, 0.774, -0.218, 54, 18],
  [9.8, 19.995, 5.122, -6.12, 0.997, -0.162, 56, 15],
  [11.4, 31.472, 7.08, -2.52, 1.67, -0.203, 60, 12],
  [13.4, 45.275, 9.506, 8.533, 3.215, -0.335, 59, 17],
  [15.1, 55.03, 13.072, 27.65, 3.623, -0.263, 51, 41],
  [17.3, 62.984, 18.57, 56.48, 3.813, -0.215, 42, 76],
  [20, 52.636, 21.804, 88.71, 4.13, -0.19, 36, 98],
] as const;

function sample(index: number, t: number, channel: 1 | 2 | 3 | 4 | 5 | 6 | 7) {
  const a = path[index]!,
    b = path[index + 1]!;
  const before = path[index - 1],
    after = path[index + 2];
  const interval = b[0] - a[0],
    u = clamp((t - a[0]) / interval, 0, 1);
  type Key = (typeof path)[number];
  const rate = (lo: Key, hi: Key) => (hi[channel] - lo[channel]) / (hi[0] - lo[0]);
  const slope = rate(a, b);
  const tangent = (other: number) =>
    slope * other <= 0 ? 0 : (2 * slope * other) / (slope + other);
  const v0 = before ? tangent(rate(before, a)) : 0;
  const v1 = after ? tangent(rate(b, after)) : slope * 0.37;
  return (
    lerp(a[channel], b[channel], u * u * (3 - 2 * u)) +
    interval * u * (1 - u) * ((1 - u) * v0 - u * v1)
  );
}

export function passengerCamera(root: Object3D, ground: (x: number, z: number) => number) {
  const eye = new Vector3(),
    forward = new Vector3(),
    base = new Vector3(),
    attitude = new Quaternion();
  const up = new Vector3(0, 1, 0);
  let pan = 0,
    tilt = 0,
    zoom = 0;
  function frame(t: number, dt: number, camera: PerspectiveCamera) {
    const settle = Math.exp(-dt * 3.65);
    pan *= settle;
    tilt *= settle;
    zoom *= settle;
    let k = 0;
    while (k < path.length - 2 && t > path[k + 1]![0]) k++;
    const exterior = smoothstep(t, 5, 13.5);
    const portrait = 1 - smoothstep(camera.aspect, 0.55, 1.5);
    eye.set(sample(k, t, 1), sample(k, t, 2), sample(k, t, 3));
    const cabin = eye.x < 2.993;
    const back = portrait * smoothstep(t, 12, 18) * 0.47;
    eye.multiplyScalar(1 + back);
    root.getWorldQuaternion(attitude);
    root.getWorldPosition(base);
    camera.position.copy(eye).applyQuaternion(attitude).add(base);
    const azimuth = sample(k, t, 4) + pan;
    const pitch = sample(k, t, 5) + tilt;
    forward
      .set(
        Math.cos(azimuth) * Math.cos(pitch),
        Math.sin(pitch),
        Math.sin(azimuth) * Math.cos(pitch),
      )
      .applyQuaternion(attitude);
    camera.focus = sample(k, t, 7) * (1 + back);
    forward.multiplyScalar(camera.focus).add(camera.position);
    if (!cabin) {
      const altitude = ground(camera.position.x, camera.position.z);
      if (Number.isFinite(altitude)) camera.position.y = Math.max(camera.position.y, altitude + 2);
    }
    camera.up
      .copy(up)
      .applyQuaternion(attitude)
      .lerp(up, 0.8 * exterior)
      .normalize();
    camera.lookAt(forward);
    const wide = Math.max(1, camera.aspect / 1.9);
    const opening = 1 + portrait * 0.36;
    const ratio = lerp(opening / wide, Math.max(1, 1.58 / Math.max(0.45, camera.aspect)), exterior);
    const lens = sample(k, t, 6);
    const fov = (2 * Math.atan(Math.tan((lens * Math.PI) / 360) * ratio) * 180) / Math.PI;
    camera.fov = clamp(fov * Math.exp(zoom), 21, 89);
    camera.near = lerp(0.016, 0.19, smoothstep(t, 5, 9));
    camera.far = 360000;
    camera.updateProjectionMatrix();
    return cabin;
  }
  return {
    frame,
    reset() {
      pan = tilt = zoom = 0;
    },
    orbit(dx: number, dy: number) {
      pan = clamp(pan - dx * 0.0038, -0.159, 0.159);
      tilt = clamp(tilt + dy * 0.0038, -0.184, 0.184);
    },
    zoom(delta: number) {
      zoom = clamp(zoom + delta * 0.00094, -0.347, 0.104);
    },
  };
}
