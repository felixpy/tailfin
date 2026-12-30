import { MathUtils, type Material, type Object3D } from 'three/webgpu';
import { isMesh } from '../../mesh';
import { AIRCRAFT_MATERIALS, AIRCRAFT_NODES } from '@/config/cirrus-nodes';

export function propeller(aircraft: Object3D) {
  const hub = aircraft.getObjectByName(AIRCRAFT_NODES.Prop_Hub);
  const disk = aircraft.getObjectByName(AIRCRAFT_NODES.Prop_BlurDisk);
  const hubRest = hub?.rotation.z ?? 0,
    diskRest = disk?.rotation.z ?? 0;
  const paint = new Map<Material, number>();
  function cache(mesh: Object3D) {
    if (!isMesh(mesh)) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (
        m.name === AIRCRAFT_MATERIALS.Mat_PropBlade ||
        m.name === AIRCRAFT_MATERIALS.Mat_PropTip ||
        m.name === AIRCRAFT_MATERIALS.Mat_PropBlur
      )
        paint.set(m, m.opacity);
    }
  }
  hub?.traverse(cache);
  disk?.traverse(cache);
  return {
    frame(elapsed: number) {
      const age = Math.max(0, elapsed - 0.85);
      const angle = 230 * (Math.min(elapsed, 0.85) - 1.44 * Math.expm1(-age / 1.44));
      const visible = MathUtils.smoothstep(age, 0.51, 3.25);
      if (hub) hub.rotation.z = hubRest + angle;
      if (disk) disk.rotation.z = diskRest - 0.21 * angle;
      for (const [m, opacity] of paint)
        m.opacity = MathUtils.lerp(
          opacity,
          m.name === AIRCRAFT_MATERIALS.Mat_PropBlur ? 0 : 1,
          visible,
        );
    },
    restore() {
      if (hub) hub.rotation.z = hubRest;
      if (disk) disk.rotation.z = diskRest;
      for (const [m, opacity] of paint) m.opacity = opacity;
    },
  };
}
