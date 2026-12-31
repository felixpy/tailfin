import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import type { DisposableBag } from '@engine/core/disposable';
import { parachute, panels } from './caps-canopy';
import { opening, forward, type Deployment } from './caps-motion';

const up = new Vector3(0, 1, 0);
const { smoothstep, lerp } = MathUtils;
const channels = new CatmullRomCurve3([
  new Vector3(0.16, 0.59, 1.47),
  new Vector3(0.29, 0.56, 1.33),
  new Vector3(0.447, 0.488, 1.15),
  new Vector3(0.557, 0.375, 1.04),
  new Vector3(0.626, 0.245, 0.82),
  new Vector3(0.658, 0.16, 0.62),
  new Vector3(0.681, 0.125, 0.31),
  new Vector3(0.694, 0.123, -0.12),
  new Vector3(0.697, 0.125, -0.51),
  new Vector3(0.69, 0.14, -0.88),
  new Vector3(0.68, 0.15, -1.06),
  new Vector3(0.66, 0.157, -1.2),
  forward,
]);
function plate(bag: DisposableBag) {
  const positions: number[] = [],
    faces: number[] = [];
  for (let j = 0; j <= 4; j++) {
    for (let i = 0; i <= 10; i++) {
      const x = (i - 5) * 0.036,
        z = (j - 2) * 0.101;
      positions.push(x, -0.23 * z - 0.935 * x * x + 0.022 * Math.abs(x), z);
      const a = j * 11 + i;
      if (j < 4 && i < 10) faces.push(a, a + 11, a + 1, a + 1, a + 11, a + 12);
    }
  }
  const g = bag.track(new BufferGeometry());
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function packAndCover(bag: DisposableBag) {
  const mount = new Group(),
    casework = new Group(),
    head = new Group();
  mount.add(casework, head);
  const finish = (color: number, metalness = 0.2) =>
    bag.track(new MeshStandardMaterial({ color, metalness, roughness: 0.54 }));
  const carbon = finish(0x242327),
    white = finish(0xe2e1db),
    orange = finish(0xad321e),
    alloy = finish(0x9e9788, 0.77);
  const hatch = plate(bag);
  const port = new Mesh(hatch, carbon),
    lid = new Mesh(hatch, white);
  port.position.copy(opening);
  lid.position.copy(opening);
  lid.position.y += 0.006;
  lid.scale.set(0.958, 1, 0.958);
  casework.add(port, lid);
  const pack = new Mesh(bag.track(new BoxGeometry(0.26, 0.56, 0.19, 1, 1, 1)), orange);
  head.add(pack);
  for (const side of [-1, 1]) {
    const strap = new Mesh(bag.track(new BoxGeometry(0.267, 0.041, 0.195)), carbon);
    strap.position.y = side * 0.171;
    head.add(strap);
  }
  const rocket = new Mesh(bag.track(new CylinderGeometry(0.044, 0.048, 0.49, 10)), alloy);
  const nozzle = new Mesh(bag.track(new CylinderGeometry(0.034, 0.072, 0.114, 10)), carbon);
  rocket.position.y = 0.643;
  nozzle.position.y = 0.385;
  head.add(rocket, nozzle);
  const pivot = new Vector3(),
    launch = new Vector3();
  function pose(state: Deployment) {
    const t = state.time;
    casework.quaternion.copy(state.attitude);
    lid.visible = t < 1.78;
    lid.position.copy(opening).y += 0.006;
    lid.rotation.set(0, 0, 0);
    if (t > 0) {
      lid.position.x -= 1.85 * t;
      lid.position.y += 6.4 * t - 4.9 * t * t;
      lid.position.z += 11.9 * t * t;
      lid.rotation.set(11 * t, 4 * t, -7 * t);
    }
    head.visible = t > 0 && t < 2.95;
    if (!head.visible) return;
    head.quaternion.copy(state.axis);
    launch.copy(up).applyQuaternion(state.axis);
    pivot.copy(state.crown).addScaledVector(launch, 0.3);
    head.position.copy(pivot);
    if (t < 0.24) head.position.addScaledVector(launch, -0.49 * (1 - smoothstep(t, 0, 0.24)));
    if (t > 1.86) {
      const away = t - 1.86;
      head.position.addScaledVector(launch, 14 * away);
      head.position.y -= 4.9 * away * away;
      head.position.x += 3 * away;
      head.rotateZ(6 * away);
    }
  }
  return { mount, pose };
}

function ropes(bag: DisposableBag, count: number, color: number, name: string) {
  const mesh = new InstancedMesh(
    bag.track(new CylinderGeometry(1, 1, 1, 6, 1, true)),
    bag.track(new MeshStandardMaterial({ color, roughness: 0.84 })),
    count,
  );
  bag.track(mesh);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.name = name;
  const unit = new Object3D(),
    v = new Vector3();
  function link(index: number, a: Vector3, b: Vector3, radius: number) {
    v.subVectors(b, a);
    const length = Math.max(0.001, v.length());
    unit.position.lerpVectors(a, b, 0.5);
    unit.scale.set(radius, length, radius);
    unit.quaternion.setFromUnitVectors(up, v.normalize());
    unit.updateMatrix();
    mesh.setMatrixAt(index, unit.matrix);
  }
  return { mesh, link };
}

export function capsRig(bag: DisposableBag) {
  const root = new Group(),
    canopy = parachute(bag),
    extract = packAndCover(bag);
  const harness = ropes(bag, 3, 0xb8915e, 'CAPS bridles');
  const fan = ropes(bag, panels * 2, 0xe4d4b3, 'CAPS suspension');
  const slider = new Mesh(
    bag.track(new TorusGeometry(0.123, 0.026, 8, 28).rotateX(Math.PI / 2)),
    bag.track(new MeshStandardMaterial({ color: 0xb39b6e, roughness: 0.45, metalness: 0.55 })),
  );
  root.add(canopy.mesh, harness.mesh, fan.mesh, slider, extract.mount);
  const at = new Vector3(),
    ring = new Vector3();
  function animate(state: Deployment) {
    extract.pose(state);
    const { junction, skirt, attitude, axis, time, extraction, fullness } = state;
    harness.mesh.visible = time > 0;
    fan.mesh.visible = slider.visible = extraction > 0.01;
    canopy.shape(state);
    if (!harness.mesh.visible) return;
    at.copy(opening).applyQuaternion(attitude);
    harness.link(0, at, junction, 0.044);
    const peel = smoothstep(time, 0.48, 1.42);
    for (let i = 0; i < 2; i++) {
      channels.getPoint(peel, at);
      at.x *= i ? 1 : -1;
      at.applyQuaternion(attitude);
      harness.link(i + 1, at, junction, 0.036 * smoothstep(peel, 0, 0.036));
    }
    harness.mesh.instanceMatrix.needsUpdate = true;
    if (!fan.mesh.visible) return;
    slider.position.lerpVectors(junction, skirt, lerp(0.965, 0.032, state.slider));
    slider.quaternion.copy(axis);
    const radius = lerp(0.071, 0.177, fullness);
    slider.scale.setScalar(radius / 0.123);
    for (let i = 0; i < panels; i++) {
      const point = canopy.edge[i]!;
      const angle = (2 * Math.PI * i) / panels;
      ring
        .set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
        .applyQuaternion(axis)
        .add(slider.position);
      fan.link(2 * i, junction, ring, 0.0083);
      fan.link(2 * i + 1, ring, point, 0.0135);
    }
    fan.mesh.instanceMatrix.needsUpdate = true;
  }
  return { root, animate };
}
