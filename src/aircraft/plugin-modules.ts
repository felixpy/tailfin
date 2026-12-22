import type { Object3D } from 'three/webgpu';
import { mapVehicles, type PluginVehicleId, type VehicleSpec } from '@/plugins/catalog';
import type { VehiclePose } from '@/plugins/sdk';
import type { AircraftRigUpdateInput, Airframe, AssemblyContext } from './runtime';

function pluginModule(id: PluginVehicleId, spec: VehicleSpec) {
  const rigs = new WeakMap<Object3D, (input: VehiclePose) => void>();
  return {
    async load() {
      const { createVehicle } = await spec.load();
      return {
        async assemble({
          bag,
          loadModel,
          sampleElevation,
          params,
          reflectSky,
        }: AssemblyContext<PluginVehicleId>): Promise<Airframe> {
          const model = await loadModel();
          const vehicle = createVehicle({
            id,
            model,
            bag,
            sampleElevation,
            reflectSky,
            lighting: params,
            reduceFlashes: () => params.reduceFlashes,
          });
          if (spec.camera.cockpit && !vehicle.eye)
            throw new Error('Missing pilot station for ' + id);
          rigs.set(vehicle.root, (pose) => vehicle.animate(pose));
          bag.add(() => rigs.delete(vehicle.root));
          return vehicle;
        },
      };
    },
    bindControls(root: Object3D) {
      const animate = rigs.get(root);
      return (input: AircraftRigUpdateInput) => {
        if (input.motion) animate?.(input.motion);
      };
    },
  };
}

export const pluginModules = mapVehicles(pluginModule);
