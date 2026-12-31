import { clamp, damp, wrapAngleRad } from '@engine/core/math';
import {
  InstancedMesh,
  MathUtils,
  Matrix3,
  Matrix4,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
  type Intersection,
} from 'three/webgpu';
import { isMesh } from '@/aircraft/mesh';
import type { FlightView } from '@/contracts';
import { INSPECTION, validInspection, type CameraProfile } from '@/config/camera-profiles';
import type { CameraRigUpdateInput as Frame } from './camera-rig';

const pole = Math.PI * 0.495;
const { minM: minDistance, maxSpans, pivotSpans } = INSPECTION;

function pick({ camera, exterior, profile }: Frame, x: number, y: number) {
  if (!exterior?.visible || !profile.inspectExterior || !(Math.abs(x) <= 1 && Math.abs(y) <= 1))
    return;
  const ray = new Raycaster();
  camera.updateMatrixWorld();
  ray.setFromCamera(new Vector2(x, y), camera);
  ray.near = camera.near;
  let nearest: Intersection | undefined;
  const hits: Intersection[] = [];
  exterior.traverseVisible((node) => {
    if (!isMesh(node) || !node.layers.test(camera.layers)) return;
    hits.length = 0;
    node.raycast(ray, hits);
    for (const hit of hits) {
      const material = Array.isArray(node.material)
        ? node.material[hit.face?.materialIndex ?? 0]
        : node.material;
      if (!material?.visible || hit.distance >= ray.far) continue;
      nearest = hit;
      ray.far = hit.distance;
    }
  });
  return nearest;
}

export function createSurfaceOrbit() {
  const pivot = new Vector3();
  const normal = new Vector3();
  const direction = new Vector3();
  const startLook = new Vector3();
  const cursor = new Vector3();
  const shift = new Vector3();
  const inverse = new Quaternion();
  let enabled = false,
    last: Frame | undefined;
  let span = 1,
    yaw = 0,
    pitch = 0,
    distance = 1,
    radius = 1;
  let approach = 1,
    startRange = 1,
    startFov = 1,
    visibleHeight = 1;
  let clearance = 0;
  const aim = () => direction.setFromSphericalCoords(1, Math.PI / 2 - pitch, yaw);
  function face(n: Vector3) {
    yaw = Math.atan2(n.x, n.z);
    pitch = Math.asin(clamp(n.y, -1, 1));
  }
  function reset() {
    last = undefined;
    enabled = false;
  }

  function inspect(x: number, y: number) {
    if (!last) return;
    const hit = pick(last, x, y);
    if (!hit) return;
    const { aircraftPosition, aircraftQuaternion, camera, profile } = last;
    inverse.copy(aircraftQuaternion).invert();
    shift.subVectors(hit.point, aircraftPosition).applyQuaternion(inverse);
    span = profile.formationSpanM;
    if (shift.length() > pivotSpans * span) return;
    pivot.copy(shift);
    cursor.copy(pivot);
    direction.subVectors(camera.position, hit.point).applyQuaternion(inverse).normalize();
    face(direction);
    normal.copy(hit.face?.normal ?? direction);
    if (hit.face) {
      const matrix = hit.object.matrixWorld.clone();
      if (hit.object instanceof InstancedMesh && hit.instanceId !== undefined) {
        const instance = new Matrix4();
        hit.object.getMatrixAt(hit.instanceId, instance);
        matrix.multiply(instance);
      }
      normal.applyNormalMatrix(new Matrix3().getNormalMatrix(matrix)).applyQuaternion(inverse);
    }
    if (normal.dot(direction) < 0) normal.negate();
    clearance = Math.min(normal.dot(direction), 0.33);
    camera.getWorldDirection(startLook).applyQuaternion(inverse);
    startRange = hit.distance;
    startFov = camera.fov;
    const height = hit.distance * 2 * Math.tan(MathUtils.degToRad(camera.fov / 2));
    distance = clamp(height / 5, minDistance, 205);
    approach = 0;
    enabled = true;
  }

  function update(input: Frame, snap: boolean, eye: Vector3, target: Vector3) {
    last = input.profile.inspectExterior ? input : undefined;
    if (!enabled || !last) return;
    const { dt, aircraftQuaternion } = input;
    const base = input.profile.exterior.chase.verticalFovDeg ?? 40;
    const lens = Math.tan(MathUtils.degToRad(base / 2));
    const blend = snap ? 1 : -Math.expm1(-24 * dt);
    cursor.lerp(pivot, blend);
    if (approach < 1) {
      approach = snap ? 1 : Math.min(1, approach + dt / (startRange > 500 ? 0.92 : 0.53));
      radius = MathUtils.lerp(
        Math.log(startRange),
        Math.log(distance),
        MathUtils.smootherstep(approach, 0, 1),
      );
    } else radius = snap ? Math.log(distance) : damp(radius, Math.log(distance), 18, dt);
    const range = Math.exp(radius);
    const settle = MathUtils.smootherstep(approach, 0, 0.72);
    const arm = Math.max(range, MathUtils.lerp(Math.min(startRange, 7), 7, settle));
    const fov = MathUtils.lerp(
      startFov,
      MathUtils.radToDeg(2 * Math.atan((lens * range) / arm)),
      settle,
    );
    visibleHeight = 2 * arm * Math.tan(MathUtils.degToRad(fov / 2));
    eye.copy(cursor).addScaledVector(aim(), arm);
    target.copy(startLook).negate().lerp(direction, settle).multiplyScalar(-arm).add(eye);
    eye.applyQuaternion(aircraftQuaternion);
    target.applyQuaternion(aircraftQuaternion);
    return fov;
  }

  return {
    reset,
    inspect,
    update,
    get active() {
      return enabled;
    },
    restore(profile: CameraProfile, view: FlightView | undefined) {
      reset();
      if (!view?.pivot || !profile.inspectExterior) return;
      span = profile.formationSpanM;
      const { x, y, z } = view.pivot;
      pivot.set(x, y, z);
      if (!validInspection(profile, x, y, z, view.zoom)) return;
      cursor.copy(pivot);
      yaw = view.yaw;
      pitch = clamp(view.pitch, -pole, pole);
      distance = clamp(view.zoom * span, minDistance, span * maxSpans);
      radius = Math.log(distance);
      normal.copy(aim());
      clearance = 0.24;
      startLook.copy(direction).negate();
      approach = 1;
      enabled = true;
    },
    view(): FlightView {
      const { x, y, z } = pivot;
      return { yaw, pitch, zoom: distance / span, pivot: { x, y, z } };
    },
    orbit(dx: number, dy: number) {
      const speed = 0.0043 * Math.min(1, distance / 7);
      yaw = wrapAngleRad(yaw - dx * speed);
      pitch = clamp(pitch + dy * speed, -pole, pole);
      const d = aim().dot(normal);
      if (d < clearance) {
        direction
          .addScaledVector(normal, -d)
          .setLength(Math.sqrt(1 - clearance ** 2))
          .addScaledVector(normal, clearance);
        face(direction);
      }
    },
    pan(dx: number, dy: number) {
      const c = Math.cos(yaw),
        s = Math.sin(yaw),
        rise = dy * Math.sin(pitch);
      shift.set(-dx * c - rise * s, dy * Math.cos(pitch), dx * s - rise * c);
      pivot.addScaledVector(shift, visibleHeight).clampLength(0, span * pivotSpans - 0.001);
    },
    dolly(factor: number) {
      distance = clamp(distance * factor, minDistance, maxSpans * span);
    },
  };
}
