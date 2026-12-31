import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three/webgpu';

export interface PhotoCapture {
  onLightningFrame(trigger: () => void): () => void;
  startPhotoMode?(): PhotoSession | undefined;
  capturePhoto(): Promise<Blob>;
}

export interface PhotoSession {
  readonly orbit: boolean;
  readonly fov: number;
  move(yaw: number, tilt: number, zoom?: number, panX?: number, panY?: number): void;
  reset(): void;
  close(): void;
}

const up = new Vector3(0, 1, 0);
const { clamp, degToRad, radToDeg } = MathUtils;

export function activityCamera(camera: PerspectiveCamera, cut: () => void) {
  let current: { apply(): void; close(): void } | undefined;
  function begin(subject?: Vector3): PhotoSession {
    current?.close();
    const eye = camera.position.clone();
    const rotation = camera.quaternion.clone();
    const { fov, focus, near, far, zoom: lens } = camera;
    const orbit = !!subject && subject.distanceToSquared(eye) > 0.16;
    const pivot = orbit ? subject.clone() : eye;
    const arm = eye.clone().sub(pivot);
    const direction = orbit
      ? arm.clone().normalize().negate()
      : camera.getWorldDirection(new Vector3());
    const right = new Vector3().crossVectors(direction, up);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0).applyQuaternion(rotation);
    right.normalize();
    const initialTilt = Math.asin(clamp(direction.y, -1, 1));
    const edge = degToRad(87);
    const transform = new Quaternion(),
      extra = new Quaternion();
    const min = Math.min(fov, 9),
      max = Math.max(fov, 96);
    let yaw = 0,
      tilt = 0,
      field = fov,
      panX = 0,
      panY = 0;

    function apply() {
      if (current !== token) return;
      transform.setFromAxisAngle(up, -yaw).multiply(extra.setFromAxisAngle(right, tilt));
      camera.position.copy(arm).applyQuaternion(transform).add(pivot);
      camera.quaternion.copy(transform).multiply(rotation);
      if (panX) camera.rotateY(-panX);
      if (panY) camera.rotateX(-panY);
      if (
        camera.fov !== field ||
        camera.zoom !== lens ||
        camera.near !== near ||
        camera.far !== far
      ) {
        camera.fov = field;
        camera.zoom = lens;
        camera.near = near;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
      camera.focus = focus;
      camera.updateMatrixWorld();
    }

    function reset() {
      if (current !== token) return;
      yaw = tilt = panX = panY = 0;
      field = fov;
      apply();
      cut();
    }
    function close() {
      if (current !== token) return;
      reset();
      current = undefined;
    }
    const token = { apply, close };
    current = token;
    return {
      orbit,
      get fov() {
        return field;
      },
      move(dx, dy, zoom = 0, x = 0, y = 0) {
        if (current !== token || ![dx, dy, zoom, x, y].every(Number.isFinite)) return;
        yaw += dx;
        tilt = clamp(tilt - dy, Math.min(0, -edge - initialTilt), Math.max(0, edge - initialTilt));
        panX = clamp(panX + x, -0.65, 0.65);
        panY = clamp(panY + y, -0.65, 0.65);
        field = clamp(
          radToDeg(2 * Math.atan(Math.tan(degToRad(field / 2)) * Math.exp(-zoom))),
          min,
          max,
        );
        apply();
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(x) + Math.abs(y) > 0.2 || Math.abs(zoom) > 0.18)
          cut();
      },
      reset,
      close,
    };
  }
  return {
    begin,
    get active() {
      return !!current;
    },
    apply() {
      current?.apply();
    },
    close() {
      current?.close();
    },
  };
}
