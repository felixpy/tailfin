import { Path, ShapeUtils, Vector2, Vector3 } from 'three/webgpu';
import { Skin } from './inflatable-skins';

function outline() {
  const curve = new Path();
  curve.moveTo(0, -0.229);
  curve.bezierCurveTo(0.096, -0.229, 0.142, -0.194, 0.142, -0.122);
  curve.bezierCurveTo(0.142, -0.037, 0.12, 0.066, 0.142, 0.19);
  curve.bezierCurveTo(0.147, 0.225, 0.121, 0.236, 0.091, 0.224);
  curve.bezierCurveTo(0.058, 0.21, 0.039, 0.187, 0, 0.187);
  const half = curve.getPoints(10);
  return half.concat(
    half
      .slice(1, -1)
      .toReversed()
      .map(({ x, y }) => new Vector2(-x, y)),
  );
}

function slot(sign: number) {
  const pts: Vector2[] = [];
  for (const end of [-1, 1]) {
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12 - 0.5) * Math.PI;
      const p = new Vector2(end * 0.024 * Math.sin(a), end * (0.037 + 0.024 * Math.cos(a)));
      p.rotateAround(new Vector2(), -sign * 0.19);
      pts.push(p.add(new Vector2(sign * 0.083, -0.111)));
    }
  }
  return pts;
}

export function board() {
  const skin = new Skin();
  const loops = [outline(), slot(-1), slot(1)];
  for (const loop of loops) {
    const grip = loop !== loops[0];
    const outset = loop.map((p, i) => {
      const next = loop[(i + 1) % loop.length]!;
      const previous = loop[(i + loop.length - 1) % loop.length]!;
      const tangent = next.clone().sub(p).normalize().add(p.clone().sub(previous).normalize());
      return new Vector2(tangent.y, -tangent.x).setLength(grip ? 0.55 : 1);
    });
    const profile = [
      [-0.019, 0, 0],
      [-0.018, 0.0042, 0],
      [-0.015, 0.008, 0],
      [-0.011, 0.0098, 0],
      [-0.009, 0.01, 0],
      [-0.0088, 0.01, 1],
      [-0.006, 0.01, 1],
      [-0.0058, 0.01, 2],
      [0.0058, 0.01, 2],
      [0.006, 0.01, 0],
      [0.011, 0.0098, 0],
      [0.015, 0.008, 0],
      [0.018, 0.0042, 0],
      [0.019, 0, 0],
    ] as const;
    for (let j = 0; j < profile.length; j++) {
      const [h, r, color] = profile[j]!;
      let distance = 0;
      for (let i = 0; i <= loop.length; i++) {
        const p = loop[i % loop.length]!;
        if (i) distance += p.distanceTo(loop[i - 1]!);
        const q = outset[i % loop.length]!;
        const ao = grip ? 0.53 + 0.47 * Math.abs(h / 0.019) : 1;
        const c = skin.add([p.x + r * q.x, h, p.y + r * q.y], distance, h, color, ao, 0.56);
        if (i && j) {
          const a = c - loop.length - 2;
          skin.index.push(a, c - 1, c, a, c, a + 1);
        }
      }
    }
  }
  const faces = ShapeUtils.triangulateShape(loops[0]!, loops.slice(1));
  const points = loops.flat();
  for (const side of [-1, 1]) {
    const offset = skin.position.length / 3;
    for (const { x, y } of points) skin.add([x, side * 0.019, y], x, y, 0, 1, 0.48);
    for (const f of faces) {
      const [a, b, c] = f.map((i) => offset + i);
      skin.index.push(a!, side === 1 ? c! : b!, side === 1 ? b! : c!);
    }
  }
  const g = skin.geometry();
  g.computeBoundingBox();
  const box = g.boundingBox!;
  const size = box.getSize(new Vector3());
  return g.center().scale(0.306 / size.x, 1, 0.48 / size.z);
}
