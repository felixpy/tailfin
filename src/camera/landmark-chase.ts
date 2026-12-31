import * as THREE from 'three/webgpu';

const targetX = 0.61;
const targetY = 0.58;

export function createLandmarkChase() {
  const local = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, -1);
  const rotation = new THREE.Quaternion();
  function solve(
    camera: THREE.PerspectiveCamera,
    distance: number,
    depth: number,
    ax: number,
    ay: number,
  ) {
    const tx = -targetX * ax,
      ty = -targetY * ay;
    const dx = (tx - ax) * depth,
      dy = (ty - ay) * depth;
    const a = 1 + tx * tx + ty * ty;
    const b = tx * dx + ty * dy;
    const c = dx * dx + dy * dy - distance * distance;
    const gap = (Math.sqrt(Math.max(0, b * b - a * c)) - b) / a;
    local.set(dx + tx * gap, dy + ty * gap, -gap).normalize();
    rotation.setFromUnitVectors(local, forward);
    local
      .set(ax * depth, ay * depth, -depth)
      .applyQuaternion(rotation)
      .applyQuaternion(camera.quaternion);
    return depth + gap;
  }

  return function compose(
    camera: THREE.PerspectiveCamera,
    span: number,
    fov: number,
    horizontal: number,
    vertical: number,
  ) {
    const distance = Math.max(1, camera.focus);
    const height = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    const width = height * camera.aspect;
    const portrait = THREE.MathUtils.smoothstep(camera.aspect, 0.76, 1.45);
    const framing = THREE.MathUtils.lerp(0.405, 0.33, portrait);
    const x = THREE.MathUtils.clamp(-0.435 * portrait + horizontal, -0.52, 0.52);
    const y = THREE.MathUtils.clamp(-0.46 + 0.23 * portrait + vertical, -0.53, 0.53);
    const edge = Math.min(
      ((1 - Math.abs(x)) * width) / Math.hypot(1, width),
      ((1 - Math.abs(y)) * height) / Math.hypot(1, height),
    );
    const separation = Math.hypot((1 + targetX) * x * width, (1 + targetY) * y * height);
    const fit = (span * 0.54) / Math.max(1e-9, Math.min(edge, separation));
    const desired = span / (2 * framing * Math.min(width, height * 1.95));
    const room = camera.far - Math.max(span, distance) - 1;
    const depth = Math.max(span * 0.63, Math.min(room, desired, Math.max(0.74 * distance, fit)));

    const baseline = Math.max(1e-9, separation * depth);
    const spread = depth >= room ? THREE.MathUtils.clamp((span * 0.54) / baseline, 1, 1.5) : 1;
    const scale = Math.min(
      spread,
      (0.97 * distance) / baseline,
      0.52 / Math.max(1e-9, Math.abs(x)),
      0.53 / Math.max(1e-9, Math.abs(y)),
    );
    const ax = x * width * scale,
      ay = y * height * scale;
    let focus = solve(camera, distance, depth, ax, ay);
    const drop = camera.position.y - 6;
    if (local.y > drop) {
      let low = 0,
        high = 1;
      for (let i = 0; i < 20; i++) {
        const fraction = (low + high) * 0.5;
        solve(camera, distance, depth, ax, ay * fraction);
        if (local.y > drop) high = fraction;
        else low = fraction;
      }
      focus = solve(camera, distance, depth, ax, ay * low);
    }
    camera.quaternion.multiply(rotation);
    camera.position.sub(local);
    camera.focus = focus;
  };
}
