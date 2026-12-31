import * as T from 'three/webgpu';
import type { ShipContext } from './spec';

export function gaiter(ctx: ShipContext, frame: T.Group, stick: T.Group) {
  const vertices: number[] = [];
  const tint: number[] = [];
  const weights: number[] = [];
  const indices: number[] = [];
  const sectors = 40;
  const centre = ctx.id === 'sky-gate' ? 0 : -5;
  function ring(r: number, h: number, weight: number, light: number) {
    const start = vertices.length / 3;
    weights.push(weight);
    for (let i = 0; i < sectors; i++) {
      const a = (2 * Math.PI * i) / sectors;
      vertices.push(
        r * Math.sin(a) * 0.001,
        h * 0.001,
        (r * Math.cos(a) + centre * weight) * 0.001,
      );
      tint.push(light, light, light);
      if (!start) continue;
      const v = start + i;
      const u = start + ((i + 1) % sectors);
      indices.push(v - sectors, u - sectors, v, u - sectors, u, v);
    }
  }
  ring(91, 42, 0, 0.24);
  for (let i = 0; i < 4; i++) {
    const r = 93 - i * 14;
    const h = 43 + i * 11;
    const t = i * 0.235;
    ring(r - 3, h, t, 0.29);
    ring(r - 0.7, h + 1.5, t, 0.72);
    ring(r, h + 3.2, t, 0.95);
    ring(r - 0.4, h + 5.1, t + 0.015, 1);
    ring(r - 2.3, h + 7.2, t + 0.044, 1);
    ring(r - 5.7, h + 8, t + 0.085, 0.9);
    ring(r - 15, h + 8.2, t + 0.186, 0.32);
    ring(r - 17.8, h + 9.5, t + 0.22, 0.18);
  }
  ring(37.5, 87, 0.94, 0.49);
  ring(38, 89.5, 0.96, 0.9);
  ring(38, 95, 1, 0.95);
  ring(36, 97, 1, 0.91);
  ring(32, 98, 1, 0.63);
  ring(12, 98, 1, 0.21);

  const g = ctx.bag.track(new T.BufferGeometry());
  g.setIndex(indices);
  const rest = new T.Float32BufferAttribute(vertices, 3);
  const p = rest.clone().setUsage(T.DynamicDrawUsage);
  g.setAttribute('position', p);
  g.setAttribute(
    'color',
    new T.Uint8BufferAttribute(
      tint.map((v) => Math.round(v * 255)),
      3,
      true,
    ),
  );
  g.computeVertexNormals();
  g.boundingSphere = new T.Sphere(new T.Vector3(), 0.128);
  const rubber = ctx.bag.track(
    new T.MeshStandardMaterial({
      name: 'Bridge · flexible spindle seal',
      color: 0x303338,
      roughness: 0.39,
      vertexColors: true,
      envMapIntensity: 0.29,
    }),
  );
  const boot = new T.Mesh(g, rubber);
  boot.name = 'Sidestick gaiter';
  boot.position.copy(stick.position);
  boot.castShadow = boot.receiveShadow = true;
  frame.add(boot);
  const last = new T.Quaternion();
  const a = new T.Vector3();
  const b = new T.Vector3();
  return () => {
    if (Math.abs(last.dot(stick.quaternion)) > 1 - 1e-11) return;
    last.copy(stick.quaternion);
    for (let j = 0; j < weights.length; j++) {
      const blend = weights[j]!;
      if (blend === 0) continue;
      for (let i = j * sectors; i < (j + 1) * sectors; i++) {
        a.fromBufferAttribute(rest, i);
        b.copy(a).applyQuaternion(last);
        a.lerp(b, blend);
        p.setXYZ(i, a.x, a.y, a.z);
      }
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  };
}
