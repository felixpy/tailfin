import { MathUtils, Matrix4, Vector3, type Group } from 'three/webgpu';
import type { Model } from '../index';
import { joint } from '../model';

export function swimClearance(model: Model, root: Group, bottom = -1.438) {
  const inverse = new Matrix4(),
    local = new Matrix4(),
    p = new Vector3();
  const markers = [
    { bone: joint(model, 'Helmet'), y: 0.048, z: 0.098, radius: 0.134 },
    { bone: joint(model, 'Pelvis'), y: -0.012, z: 0.013, radius: 0.164 },
  ];
  for (const side of ['L', 'R']) {
    const add = (name: string, y: number, z: number, radius: number) =>
      markers.push({ bone: joint(model, name + side), y, z, radius });
    add('Arm', 0, 0, 0.102);
    add('Elbow', 0, 0, 0.088);
    add('Wrist', 0, 0, 0.068);
    add('Wrist', 0.076, 0.083, 0.037);
    add('Wrist', -0.016, 0.145, 0.063);
    add('Hip', 0, -0.1, 0.132);
    add('Knee', 0, 0, 0.099);
    add('Ankle', 0, -0.013, 0.08);
    add('Ankle', 0.158, -0.023, 0.08);
  }
  return function resolve(transition?: number | 'brace') {
    root.updateWorldMatrix(true, true);
    if (root.parent) inverse.copy(root.parent.matrixWorld).invert();
    let dx = 0,
      dy = 0,
      dz = 0;
    for (const { bone, y, z, radius: r } of markers) {
      local.multiplyMatrices(inverse, bone.matrixWorld);
      p.set(0, y, z).applyMatrix4(local);
      const amount =
        transition === 'brace'
          ? MathUtils.smoothstep(r - p.y, -0.01, 0.02)
          : transition === undefined
            ? 1
            : transition * MathUtils.smoothstep(r - p.y, -0.34, 0);
      if (!amount) continue;
      dx = MathUtils.lerp(dx, MathUtils.clamp(dx, -3.787 + r - p.x, 3.787 - r - p.x), amount);
      dy = Math.max(dy, bottom + r - p.y);
      dz = MathUtils.lerp(dz, MathUtils.clamp(dz, -8.987 + r - p.z, 5.987 - r - p.z), amount);
    }
    root.position.x += dx;
    root.position.y += dy;
    root.position.z += dz;
    if (dx || dy || dz) root.updateWorldMatrix(false, true);
  };
}
