export {
  defaultOutfit,
  createEquipmentRegistry,
  type EquipmentDefinition,
} from '@/gameplay/wardrobe';
export type { VehicleSound, VehicleAudioBus } from '@/config/vehicle-audio';
export { trampolineScore } from '@/gameplay/challenges/trampoline';
import type { VehicleSound } from '@/config/vehicle-audio';
import type { Object3D, Node, PerspectiveCamera, Texture, Vector3 } from 'three/webgpu';
import type { AudioProfile } from '@/config/audio-profiles';
import type { CameraProfile } from '@/config/camera-profiles';
import type { FlightProfile } from '@/config/flight-profiles';
import type { MotionControls, MotionCycle } from '@/config/vehicle-motion';
import type { DisposableBag } from '@engine/core/disposable';
export { DisposableBag } from '@engine/core/disposable';
import type { LoadedGLB } from '@engine/three/asset-loader';
import type { CameraMode, WeatherPreset, WaterVolume } from '@/contracts';
import type {
  AircraftActionStatus,
  ActionChoice,
  LocalizedText,
  Outfit,
} from '@/gameplay/aircraft-action';
export type {
  AircraftActionStatus,
  ExperienceSpec,
  ExperienceView,
  Outfit,
  Profile,
  ActionChoice,
  ActionPrompt,
  ActionResult,
  LocalizedText,
} from '@/gameplay/aircraft-action';
import type { AirspaceExtensions } from '@/config/airspace';

export type {
  AirspaceContext,
  BehaviorContext,
  BehaviorSpec,
  EncounterPlan,
  FlightBehavior,
  FlightIntent,
  FormationSpec,
  StationOffset,
  TrafficProvider,
  TrafficTrack,
  WorldEventSpec,
} from '@/config/airspace';

export type {
  MotionDriver,
  MotionOutput,
  IntegratedDriver,
  IntegratedStep,
  MotionStep,
  MotionControls,
  GuidanceStep,
  MotionPose,
  MotionReset,
  MotionCycle,
} from '@/config/vehicle-motion';
export type {
  VehicleMotion,
  IntegratedMotion,
  FixedWingProfile,
  FlightProfile,
  SpeedEnvelope,
} from '@/config/flight-profiles';
export type { FlightEnvelope, FlightInstruments, FlightOptions } from '@/config/flight-envelope';
export { LIGHT_CRUISE, HEAVY_CRUISE, speedsFromMps } from '@/config/flight-profiles';
export { FEET_TO_METERS, METERS_TO_FEET, MPS_TO_KT, KT_TO_MPS } from '@/config/units';
export type { AudioProfile } from '@/config/audio-profiles';
export type { CameraProfile } from '@/config/camera-profiles';
export type { LoadedGLB as Model } from '@engine/three/asset-loader';

export interface ModelAsset {
  readonly model: string;
  readonly requiredNodes: readonly string[];
}

export interface FlightPhotos {
  readonly exterior: string;
  readonly cockpit: string;
}
export type PairingArt =
  | string
  | (FlightPhotos & { readonly liveries?: Readonly<Record<string, FlightPhotos>> });
type Covers = Readonly<Record<string, PairingArt>>;

export interface LiverySpec {
  readonly id: string;
  readonly name: LocalizedText;
  readonly photos?: FlightPhotos;
  readonly colors: readonly [string, string];
}

export interface VehicleSpec {
  readonly category?: 'general' | 'airliner' | 'transport' | 'mount' | 'skypark' | 'space';
  readonly manufacturer: string;
  readonly model: string;
  readonly prefixWithTag?: boolean;
  readonly localizedModel?: Readonly<Record<string, string>>;
  readonly tag: string;
  readonly aliases?: readonly string[];
  readonly span: number;
  readonly art: string;
  readonly covers?: Covers;
  readonly assets: ModelAsset;
  readonly motion: FlightProfile;
  readonly retractableGear?: boolean;
  readonly camera: CameraProfile;
  readonly audio: AudioProfile;
  readonly shadowHalfExtentM: number;
  readonly seat?: string;
  readonly ridersEnabled?: boolean;
  readonly liveries?: readonly LiverySpec[];
  readonly primary?: {
    readonly label: LocalizedText;
    readonly active: LocalizedText;
    readonly follow: boolean;
  };
  load(): Promise<{ createVehicle(context: VehicleContext): Vehicle }>;
}

export interface RiderSpec {
  readonly name: LocalizedText;
  readonly seats: readonly string[];
  readonly covers?: Covers;
  readonly assets: ModelAsset;
  load(): Promise<{ createRider(context: RiderContext): Rider }>;
}

export interface TailfinPlugin extends Partial<AirspaceExtensions> {
  readonly apiVersion: 1;
  readonly id: string;
  readonly vehicles: Readonly<Record<string, VehicleSpec>>;
  readonly riders: Readonly<Record<string, RiderSpec>>;
}

export interface SeatMotion {
  readonly pitchRad: number;
  readonly bankRightRad: number;
  readonly heaveG: number;
  readonly brace?: number;
}

export interface Seat {
  readonly anchor: Object3D;
  readonly fixedSightline?: boolean;
  readonly forwardLeanRad?: number;
  readonly motion?: SeatMotion;
  readonly leftGrip: Object3D;
  readonly rightGrip: Object3D;
  readonly leftStep: Object3D;
  readonly rightStep: Object3D;
  setOccupied?(occupied: boolean): void;
}

export interface VehiclePose {
  readonly greeting?: { readonly progress: number; readonly bearingRad: number };
  readonly dt: number;
  readonly elapsed: number;
  readonly weather: WeatherPreset;
  readonly cameraMode: CameraMode;
  readonly speedMps: number;
  readonly flapsActual?: number;
  readonly gearActual?: number;
  readonly gLoad?: number;
  readonly verticalSpeedMps: number;
  readonly pitchRad: number;
  readonly pitchRateRadS?: number;
  readonly bankRightRad: number;
  readonly throttle: number;
  readonly roll: number;
  readonly pitch: number;
  readonly yaw: number;
  readonly cycle: MotionCycle | undefined;
}

export interface VehicleContext {
  readonly airflow?: {
    readonly wind: { readonly x: number; readonly z: number };
    readonly cloudCoverage: number;
    readonly visible: boolean;
  };
  readonly outfit?: () => Outfit | undefined;
  readonly character?: () => import('@/gameplay/characters').CharacterId | undefined;
  readonly id: string;
  readonly exteriorOnly?: boolean;
  readonly model: LoadedGLB;
  readonly bag: DisposableBag;
  readonly reflectSky?: RiderContext['reflectSky'];
  readonly lighting: { readonly sunElevation: number; readonly sunAzimuth: number };
  readonly reduceFlashes: () => boolean;
  readonly sampleElevation: (x: number, z: number) => number;
}

export interface ActionPilot {
  readonly tricks?: boolean;
  photoSubject?(): Vector3 | undefined;
  photoLens?(camera: PerspectiveCamera): void;
  readonly button?: import('@/gameplay/expedition').CharacterButton;
  readonly waterVolume?: WaterVolume | undefined;
  readonly blackout?: number | undefined;
  readonly recoveryMount?: Object3D | undefined;
  readonly locomotion?: 'walk' | 'swim' | undefined;
  geo?(origin: { lat: number; lon: number }): { lat: number; lon: number };
  readonly position: Vector3;
  readonly velocity: Vector3;
  control(input: MotionControls): void;
}

export interface ActionController {
  readonly world: Object3D;
  readonly inputCue?: string | undefined;
  readonly pilot?: ActionPilot | undefined;
  readonly localExterior?: boolean | undefined;
  readonly holdCarrier?: boolean;
  readonly orbitalScene?: boolean;
  readonly following: boolean;
  readonly fStop?: number | undefined;
  readonly climbM?: number;
  readonly shadowFocus?: Vector3 | undefined;
  readonly shadowHalfExtentM?: number | undefined;
  prepare?(draw: () => void): void;
  status(): AircraftActionStatus;
  startExperience?(id: string, arrival?: 'elevator'): boolean;
  readonly connection?: string | undefined;
  selectView?(id: number): boolean;
  chooseDestination?(id: string): boolean;
  choose?(axis: ActionChoice['axis'], index: 0 | 1): boolean;
  trigger(follow: boolean, arrival?: 'elevator' | 'lift'): boolean;
  step(
    dt: number,
    velocity: Vector3,
    wind: { readonly x: number; readonly z: number },
    camera: PerspectiveCamera,
  ): boolean;
  rebase(reproject: (x: number, z: number) => { x: number; z: number }): void;
  releaseView(): void;
  orbit(dx: number, dy: number): void;
  zoom(delta: number): void;
  reset(): void;
}

export interface VehicleAction extends ActionController {
  readonly atReturnDoor?: boolean;
  readonly id: 'primary';
}

export interface CameraFeed {
  readonly screen: Object3D;
  readonly hide: readonly Object3D[];
  readonly channel: number;
  readonly focused: boolean;
  cycle(direction: 'left' | 'right'): void;
  aim(camera: PerspectiveCamera): void;
  present(texture: Texture | null): void;
}

export interface Vehicle {
  readonly feed?: CameraFeed;
  readonly root: Object3D;
  readonly exterior: Object3D;
  readonly seat?: Seat;
  bindLivery?(exterior: Object3D, bag: DisposableBag, preview: boolean): (id: string) => void;
  readonly eye?: Object3D;
  readonly soloPortrait?: { readonly focus: Object3D; readonly distanceM: number };
  readonly action?: VehicleAction;
  readonly sound?: VehicleSound;
  animate(pose: VehiclePose): void;
  preparePreview?(model: Object3D, bag: DisposableBag): void;
  activate?(): void;
}

export interface RiderContext {
  readonly id: string;
  readonly reflectSky?: (
    at: Node<'vec3'>,
    ray: Node<'vec3'>,
    surface?: 'terrain' | 'orbit' | 'glazing',
  ) => Node<'vec3'>;
  readonly model: LoadedGLB;
  readonly seat: Seat;
  readonly seatType?: string;
  readonly bag: DisposableBag;
}

export interface Rider {
  readonly canWave?: boolean;
  readonly eye?: Object3D;
  mount?(): void;
  readonly root: Object3D;
  animate(pose: VehiclePose): void;
}
