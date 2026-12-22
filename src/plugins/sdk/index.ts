export type { VehicleSound, VehicleAudioBus } from '@/config/vehicle-audio';
import type { VehicleSound } from '@/config/vehicle-audio';
import type { Object3D, Node, PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { AudioProfile } from '@/config/audio-profiles';
import type { CameraProfile } from '@/config/camera-profiles';
import type { FlightProfile } from '@/config/flight-profiles';
import type { MotionCycle } from '@/config/vehicle-motion';
import type { DisposableBag } from '@engine/core/disposable';
import type { LoadedGLB } from '@engine/three/asset-loader';
import type { CameraMode, WeatherPreset } from '@/contracts';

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

export interface LocalizedText {
  readonly en: string;
  readonly [locale: string]: string;
}

/** One exterior photo, or both exterior and first-person photos of a specific pairing. */
export interface FlightPhotos {
  readonly exterior: string;
  readonly cockpit: string;
}
export type PairingArt =
  | string
  | (FlightPhotos & { readonly liveries?: Readonly<Record<string, FlightPhotos>> });
type Covers = Readonly<Record<string, PairingArt>>;

export interface LiverySpec {
  /** Unique within a vehicle. The first entry is the factory finish. */
  readonly id: string;
  readonly name: LocalizedText;
  /** Optional unoccupied views. Pair-specific photos belong to the vehicle or rider's covers. */
  readonly photos?: FlightPhotos;
  /** A pair of sRGB swatches for the hangar. */
  readonly colors: readonly [string, string];
}

export interface VehicleSpec {
  readonly category?: 'general' | 'airliner' | 'transport' | 'mount';
  readonly manufacturer: string;
  readonly model: string;
  readonly tag: string;
  readonly aliases?: readonly string[];
  readonly span: number;
  readonly art: string;
  /** Optional photos keyed by rider ID. A rider can override its own pairing. */
  readonly covers?: Covers;
  readonly assets: ModelAsset;
  readonly motion: FlightProfile;
  readonly retractableGear?: boolean;
  readonly camera: CameraProfile;
  readonly audio: AudioProfile;
  readonly shadowHalfExtentM: number;
  readonly seat?: string;
  /** Set false to reserve the seat without exposing or loading crew. */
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
  /** Optional in-flight photos keyed by vehicle ID. The hangar can also render the pair locally. */
  readonly covers?: Covers;
  readonly assets: ModelAsset;
  load(): Promise<{ createRider(context: RiderContext): Rider }>;
}

export interface TailfinPlugin {
  readonly apiVersion: 1;
  readonly id: string;
  readonly vehicles: Readonly<Record<string, VehicleSpec>>;
  readonly riders: Readonly<Record<string, RiderSpec>>;
}

/** Local motion in addition to the flight pose. A vehicle writes this before its rider is evaluated. */
export interface SeatMotion {
  readonly pitchRad: number;
  readonly bankRightRad: number;
  /** Normal acceleration at the cushion in g, positive when the rider is pressed into the seat. */
  readonly heaveG: number;
  /** Anticipation of an impulse, from relaxed (0) to braced (1). */
  readonly brace?: number;
}

/** The seat origin is the surface of the cushion under the pelvis. A rider faces -Z, with +Y up. */
export interface Seat {
  readonly anchor: Object3D;
  /** Keep the calibrated instrument sightline when the pilot changes. */
  readonly fixedSightline?: boolean;
  /** Torso inclination to reach forward-mounted flight controls, leaving both hips seated. */
  readonly forwardLeanRad?: number;
  readonly motion?: SeatMotion;
  /** The grip's local +Y points up through the thumb. Local −Z points from the wrist to the knuckles. */
  readonly leftGrip: Object3D;
  readonly rightGrip: Object3D;
  readonly leftStep: Object3D;
  readonly rightStep: Object3D;
  /** Vehicle-owned tack may be removed or stowed when the saddle is empty. */
  setOccupied?(occupied: boolean): void;
}

export interface VehiclePose {
  /** One shared gesture clock for the seat, controls and rider. Positive bearing looks right. */
  readonly greeting?: { readonly progress: number; readonly bearingRad: number };
  readonly dt: number;
  readonly elapsed: number;
  readonly weather: WeatherPreset;
  readonly cameraMode: CameraMode;
  readonly speedMps: number;
  /** Normalised deployment fractions after the motion and gear steps. */
  readonly flapsActual?: number;
  readonly gearActual?: number;
  readonly gLoad?: number;
  readonly verticalSpeedMps: number;
  readonly pitchRad: number;
  /** Measured over the last simulation step. Positive rotates the nose up. */
  readonly pitchRateRadS?: number;
  readonly bankRightRad: number;
  readonly throttle: number;
  readonly roll: number;
  readonly pitch: number;
  readonly yaw: number;
  readonly cycle: MotionCycle | undefined;
}

export interface VehicleContext {
  readonly id: string;
  readonly model: LoadedGLB;
  readonly bag: DisposableBag;
  readonly reflectSky?: RiderContext['reflectSky'];
  readonly lighting: { readonly sunElevation: number; readonly sunAzimuth: number };
  readonly reduceFlashes: () => boolean;
  readonly sampleElevation: (x: number, z: number) => number;
}

/** Scene-space effects live outside the model. Step returns true on a camera cut. */
export interface ActionController {
  readonly world: Object3D;
  readonly following: boolean;
  /** Optional lens aperture. Set the tracking camera's focus distance in metres. */
  readonly fStop?: number | undefined;
  readonly climbM?: number;
  readonly shadowFocus?: Vector3 | undefined;
  prepare?(draw: () => void): void;
  status(): { busy: boolean; elapsedSeconds: number; following: boolean };
  trigger(follow: boolean): boolean;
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
  readonly id: 'primary';
}

export interface Vehicle {
  readonly root: Object3D;
  readonly exterior: Object3D;
  readonly seat?: Seat;
  /** Return a setter for this particular exterior. Preview materials must be isolated from flight. */
  bindLivery?(exterior: Object3D, bag: DisposableBag, preview: boolean): (id: string) => void;
  /** Attached eye in the model hierarchy. The host samples it after the pose. */
  readonly eye?: Object3D;
  /** Optional subject for the portrait shot with an empty seat. */
  readonly soloPortrait?: { readonly focus: Object3D; readonly distanceM: number };
  readonly action?: VehicleAction;
  readonly sound?: VehicleSound;
  animate(pose: VehiclePose): void;
  preparePreview?(model: Object3D, bag: DisposableBag): void;
  activate?(): void;
}

export interface RiderContext {
  readonly id: string;
  readonly reflectSky?: (at: Node<'vec3'>, ray: Node<'vec3'>) => Node<'vec3'>;
  readonly model: LoadedGLB;
  readonly seat: Seat;
  readonly seatType?: string;
  readonly bag: DisposableBag;
}

export interface Rider {
  readonly canWave?: boolean;
  /** Optional first-person camera origin in the animated hierarchy. Look direction stays under user control. */
  readonly eye?: Object3D;
  /** Called once after attachment if no flight pose has been sampled yet. */
  mount?(): void;
  readonly root: Object3D;
  animate(pose: VehiclePose): void;
}
