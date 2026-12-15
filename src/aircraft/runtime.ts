import type { DisposableBag } from '@engine/core/disposable';
import type { LoadedGLB } from '@engine/three/asset-loader';
import type * as THREE from 'three/webgpu';
import type { AircraftDefinition, FLEET } from '@/config/fleet.catalog';
import type {
  AircraftId,
  AtmosphereCloudsHandle,
  CameraMode,
  WeatherPreset,
  FlightSettings,
  FlightTelemetry,
  SatelliteMapSource,
} from '@/contracts';
import type { PaintRig } from './flight-livery';

export interface AircraftEnvironment {
  readonly params: Readonly<FlightSettings>;
  readonly sampleElevation: (x: number, z: number) => number;
  readonly sampleCloudDensity: AtmosphereCloudsHandle['sampleCloudDensityCPU'];
  readonly getSatelliteMapSource: () => SatelliteMapSource | null;
}

interface AssetContext<Assets extends AircraftDefinition['assets']> extends AircraftEnvironment {
  readonly card: Omit<AircraftDefinition, 'assets'> & { readonly assets: Assets };
  readonly bag: DisposableBag;
  loadModel(): Promise<LoadedGLB>;
}

/** Variants share an assembler when they share assets, even with different flight profiles. */
export type AssemblyContext<Id extends AircraftId> = AssetContext<(typeof FLEET)[Id]['assets']>;

/** An assembled aircraft stays detached until a selection is committed. */
export interface Airframe {
  readonly root: THREE.Object3D;
  readonly exterior: THREE.Object3D;
  readonly rig: PaintRig;
  activate?(): void;
  update?(
    telemetry: FlightTelemetry,
    dt: number,
    elapsed: number,
    wetness: number,
    rain: number,
  ): void;
  preparePreview?(model: THREE.Object3D, bag: DisposableBag): void;
}

export interface AircraftRigUpdateInput {
  dt: number;
  elapsed: number;
  weather: WeatherPreset;
  cameraMode: CameraMode;
  rpm: number;
  throttle: number;
  flapsActual: number;
  aileronDeflection: number;
  elevatorDeflection: number;
  rudderDeflection: number;
  /** 0 = retracted, 1 = extended. Fixed-gear airframes ignore this. */
  gearActual: number;
}
