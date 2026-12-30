import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { activityCamera } from '@/capture/activity-camera';

function stage() {
  const camera = new PerspectiveCamera(58, 2, 0.049, 75000);
  camera.position.set(210, 10700, 48);
  const target = new Vector3(209, 10699, 44);
  camera.lookAt(target);
  camera.rotateZ(0.25);
  camera.rotateY(-0.11);
  camera.zoom = 1.1;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const saved = camera.clone();
  const cut = vi.fn<() => void>();
  const photo = activityCamera(camera, cut);
  const restored = () => {
    expect(camera.position.distanceTo(saved.position)).toBeLessThan(1e-8);
    expect(camera.quaternion.angleTo(saved.quaternion)).toBeLessThan(1e-7);
    expect(camera.projectionMatrix.equals(saved.projectionMatrix)).toBe(true);
    expect(camera.focus).toBe(saved.focus);
  };
  return { camera, target, saved, photo, cut, restored };
}
describe('activity framing', () => {
  it('preserves the off-centre subject and bank, restores the live lens after a reset and exit', () => {
    const { camera, target, saved, photo, cut, restored } = stage();
    const center = target.clone().project(camera),
      range = target.distanceTo(camera.position);
    const frame = photo.begin(target);
    expect(frame.orbit).toBe(true);
    expect(photo.active).toBe(true);
    photo.apply();
    restored();
    frame.move(2.5, -1.4);
    expect(target.clone().project(camera).distanceTo(center)).toBeLessThan(1e-8);
    expect(target.distanceTo(camera.position)).toBeCloseTo(range, 8);
    frame.move(-2.5, 0, 0.8, 0.09, -0.12);
    expect(frame.fov).toBeLessThan(saved.fov);
    camera.focus = 52;
    camera.near = 1;
    camera.far = 700;
    camera.zoom = 2;
    frame.reset();
    restored();
    frame.move(1, 2, -1);
    frame.close();
    restored();
    expect(photo.active).toBe(false);
    expect(cut).toHaveBeenCalled();
  });
  it('looks around in place for first person and ignores a closed session', () => {
    const { camera, target, saved, photo, restored } = stage();
    const first = photo.begin();
    expect(first.orbit).toBe(false);
    first.move(0.81, -0.54, 14);
    expect(first.fov).toBe(9);
    expect(camera.position.equals(saved.position)).toBe(true);
    expect(saved.quaternion.angleTo(camera.quaternion)).toBeGreaterThan(0.3);
    const next = photo.begin(target);
    next.move(NaN, 1, 2);
    first.move(0.5, 1);
    first.close();
    restored();
    expect(photo.active).toBe(true);
    next.move(-1, 0, -20);
    expect(next.fov).toBe(96);
    photo.close();
    restored();
  });
  it('keeps both vertical directions finite, including a subject directly below the eye', () => {
    const { camera, photo } = stage();
    for (const sign of [-1, 1]) {
      const subject = camera.position.clone();
      subject.y += sign * 24;
      camera.lookAt(subject);
      camera.updateMatrixWorld();
      const frame = photo.begin(subject);
      for (const pitch of [-10, 10]) {
        frame.move(1, pitch);
        expect(camera.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        expect(subject.clone().project(camera).length()).toBeLessThan(1.01);
      }
      frame.close();
    }
  });
});
