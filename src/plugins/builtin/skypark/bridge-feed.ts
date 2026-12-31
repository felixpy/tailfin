import { Quaternion, Vector3, type Object3D } from 'three/webgpu';
import type { CameraFeed } from '@/plugins/sdk';
import { slipstreamLayer } from './hull-flow';
import type { createBridge } from './bridge';
import type { createBridgeTour } from './bridge-tour';

export function bridgeFeed(
  ship: Object3D,
  bridge: ReturnType<typeof createBridge>,
  activity: Object3D,
  tour: ReturnType<typeof createBridgeTour>,
): CameraFeed {
  const { panel, tune } = bridge.display;
  const orientation = new Quaternion();
  const target = new Vector3();
  return {
    screen: panel,
    hide: [bridge.root, activity],
    get channel() {
      return tour.channel;
    },
    get focused() {
      return tour.focused;
    },
    cycle: tour.cycle,
    aim(camera) {
      camera.layers.enable(slipstreamLayer);
      const view = tour.view;
      ship.getWorldQuaternion(orientation);
      camera.fov = view.fov;
      camera.position.fromArray(view.eye);
      camera.lookAt(target.fromArray(view.target));
      camera.focus = target.distanceTo(camera.position);
      camera.position.applyMatrix4(ship.matrixWorld);
      camera.quaternion.premultiply(orientation);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
    present(texture) {
      if (texture) tune(tour.channel, tour.view.code);
      panel.visible = !!texture;
      if (panel.material.map === texture) return;
      panel.material.map = texture;
      panel.material.needsUpdate = true;
    },
  };
}
