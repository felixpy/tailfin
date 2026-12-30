import { Group, Matrix4, Vector3, type Object3D } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { createInflatable } from './inflatables';
import { poolDrift, type SwimPoint } from './pool-drift';
import { waterDatum } from './pool-entry';

export function swimmerContacts() {
  const pool = new Matrix4();
  let source: Object3D | undefined;
  const points: (SwimPoint & { joint: Object3D; offset: Vector3 })[] = [];
  function bind(model: Object3D) {
    points.length = 0;
    function add(name: string, radius: number, z = 0, y = 0, x = 0) {
      const joint = model.getObjectByName(name);
      if (joint)
        points.push({
          joint,
          radius,
          offset: new Vector3(x, y, z),
          from: new Vector3(),
          to: new Vector3(),
        });
    }
    add('Helmet', 0.131, 0.096, 0.041);
    add('Nape', 0.118);
    add('Chest', 0.163);
    add('Spine', 0.153);
    add('Pelvis', 0.164);
    for (const s of ['L', 'R']) {
      const side = s === 'L' ? 1 : -1;
      add('Clavicle' + s, 0.105);
      add('Arm' + s, 0.099);
      add('Arm' + s, 0.073, 0.15, 0.012, 0.019 * side);
      add('Elbow' + s, 0.068);
      add('Forearm' + s, 0.055, 0.15, 0.012, 0.054 * side);
      add('Wrist' + s, 0.048);
      add('Wrist' + s, 0.052, 0.092);
      add('Thumb2' + s, 0.021, 0.017, 0.01, 0.018 * side);
      add('Thumb3' + s, 0.018, 0.021, 0.008, 0.029 * side);
      add('Middle3' + s, 0.017, 0.015, -0.007);
      add('Index3' + s, 0.022, 0.019, -0.011);
      add('Little3' + s, 0.014, 0.013, 0, -0.006 * side);
      add('Knee' + s, 0.088);
      add('Ankle' + s, 0.069);
      add('Ankle' + s, 0.061, -0.018, 0.15);
    }
  }
  return (avatar?: Group) => {
    const model = avatar?.visible ? avatar.children[0] : undefined;
    const fresh = source !== model;
    source = model;
    if (!avatar || !model) return;
    if (fresh) bind(model);
    if (avatar.parent) pool.copy(avatar.parent.matrixWorld).invert();
    else pool.identity();
    for (const p of points) {
      p.from.copy(p.to);
      p.to.copy(p.offset).applyMatrix4(p.joint.matrixWorld).applyMatrix4(pool);
      if (fresh || p.from.distanceToSquared(p.to) > 0.64) p.from.copy(p.to);
    }
    return points;
  };
}

export function floatingGear(ctx: VehicleContext) {
  const drift = poolDrift(ctx.id);
  const root = new Group();
  root.name = 'Pool · leisure water';
  const set = drift.rafts.map((body) => {
    const rig = createInflatable(ctx, body.kind, body.variant);
    if (body.kind === 'ball')
      rig.children[0]!.rotation.set(0.62 + body.variant * 0.45, body.yaw, 0.41);
    root.add(rig);
    return { body, rig };
  });
  const contacts = swimmerContacts();
  function animate(dt: number, head?: Vector3, centre?: Vector3, avatar?: Group) {
    drift.step(dt, head, centre, contacts(head ? avatar : undefined));
    for (const { body, rig } of set) {
      rig.position.set(body.x, waterDatum + body.lift, body.z);
      rig.rotation.set(body.pitch, body.yaw, body.roll, 'ZXY');
      if (body.kind === 'ball' && dt > 0 && Number.isFinite(dt)) {
        const spin = rig.children[0]!.rotation;
        spin.x += body.vz * Math.min(dt, 0.2) * 1.61;
        spin.z -= body.vx * Math.min(dt, 0.2) * 1.61;
      }
    }
  }
  animate(0);
  return { root, animate, rafts: drift.rafts };
}
