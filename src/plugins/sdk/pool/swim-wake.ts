import { Matrix4, MathUtils, Quaternion, Vector3, type Group } from 'three/webgpu';
import type { Model, VehicleContext } from '../index';
import { joint } from '../model';
import { waterDatum as level } from './pool-entry';
import { particles } from './splash-spray';

type Ripple = (x: number, z: number) => void;
const { smoothstep, clamp } = MathUtils;
function shed(ctx: VehicleContext, world: Group, air: boolean) {
  const count = air ? 248 : 484;
  const mesh = particles(ctx, count, !air);
  world.add(mesh);
  mesh.visible = false;
  const drops = Array.from({ length: count }, () => ({
    position: new Vector3(),
    velocity: new Vector3(),
    radius: 0,
    life: 0,
  }));
  const orientation = new Quaternion(),
    scale = new Vector3(),
    transform = new Matrix4(),
    axis = new Vector3(0, 1, 0),
    dir = new Vector3();
  const random = Math.random;
  let cursor = 0;
  function emit(p: Vector3, v: Vector3, n: number, energy: number) {
    for (let i = 0; i < n; i++) {
      const dot = drops[cursor]!;
      cursor = (cursor + 1) % count;
      const angle = 2 * Math.PI * random(),
        spread = 0.022 + 0.083 * random();
      const x = Math.cos(angle),
        z = Math.sin(angle);
      dot.position.set(
        p.x + spread * x,
        air ? level + 0.004 : Math.min(level - 0.008, p.y + random() * 0.04),
        p.z + spread * z,
      );
      const push = (air ? 0.37 : 0.105) + random() * energy * (air ? 1.22 : 0.56);
      dot.velocity.set(
        v.x * 0.23 + x * push,
        air ? 0.62 + random() * energy * 1.85 : -random() * energy * 1.82,
        v.z * 0.23 + z * push,
      );
      dot.radius = 0.0016 + 0.0048 * random() ** 2;
      dot.life = air ? 0.61 : 0.32 + random() * 0.85;
    }
  }
  function step(dt: number, clear: boolean) {
    let live = 0;
    for (const d of drops) {
      if (clear) d.life = 0;
      if (d.life <= 0) continue;
      const { position: p, velocity: v } = d;
      d.life -= dt;
      v.multiplyScalar(Math.exp(-(air ? 1.1 : 6.3) * dt));
      v.y += (air ? -9.81 : 1.28) * dt;
      p.addScaledVector(v, dt);
      if ((air ? p.y < level : p.y > level) || Math.abs(p.x) > 3.783 || p.z > 5.98 || p.z < -8.98) {
        d.life = 0;
        continue;
      }
      const r = d.radius * smoothstep(d.life, 0, 0.135);
      const stretch = air ? 1 + v.length() * 0.48 : 0.89;
      if (air) orientation.setFromUnitVectors(axis, dir.copy(v).normalize());
      scale.set(r, r * stretch, r);
      mesh.setMatrixAt(live++, transform.compose(p, orientation, scale));
    }
    mesh.count = live;
    mesh.visible = live > 0;
    if (live) mesh.instanceMatrix.needsUpdate = true;
  }
  return { emit, step };
}

export function swimWake(ctx: VehicleContext, world: Group, ripple: Ripple) {
  const spray = shed(ctx, world, true),
    bubbles = shed(ctx, world, false);
  const pool = new Matrix4(),
    p = new Vector3(),
    v = new Vector3();
  let contacts: ReturnType<typeof bind> = [];
  let live = false;
  function bind(model: Model) {
    return (['WristL', 'WristR', 'AnkleL', 'AnkleR'] as const).map((name) => ({
      joint: joint(model, name),
      foot: name.startsWith('Ankle'),
      last: new Vector3(),
      cool: 0,
    }));
  }
  return {
    attach(model?: Model) {
      live = false;
      contacts = model ? bind(model) : [];
    },
    step(dt: number, enabled: boolean, cut: boolean) {
      const clear = cut || dt > 0.18;
      spray.step(dt, clear);
      bubbles.step(dt, clear);
      if (!enabled || dt <= 0) {
        live = false;
        return;
      }
      pool.copy(world.matrixWorld).invert();
      for (const c of contacts) {
        p.set(0, c.foot ? 0.13 : 0, c.foot ? -0.01 : 0.118)
          .applyMatrix4(c.joint.matrixWorld)
          .applyMatrix4(pool);
        const prev = c.last;
        c.cool -= dt;
        if (live && !clear && c.cool <= 0) {
          v.subVectors(p, prev).divideScalar(dt).clampLength(0, 4.5);
          const power = clamp(v.length() / 3.6, 0, 1);
          if (
            p.y < level + 0.04 &&
            prev.y > level - 0.048 &&
            Math.abs(v.y) > 0.23 &&
            power > 0.19
          ) {
            const entry = v.y < 0;
            if (entry && !c.foot) ripple(p.x, p.z);
            spray.emit(p, v, Math.round((c.foot ? 19 : 47) * power), power * (entry ? 1 : 0.54));
            if (entry) bubbles.emit(p, v, Math.round((c.foot ? 24 : 56) * power), power);
            c.cool = 0.104;
          } else if (p.y < level && p.y > level - 0.28 && v.y < -0.17 && power > 0.29) {
            bubbles.emit(p, v, Math.round(14 * power), power * 0.54);
            c.cool = 0.055;
          }
        }
        prev.copy(p);
      }
      live = true;
    },
  };
}
