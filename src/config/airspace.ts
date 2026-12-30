import type { FlightIntent, MotionPose } from './vehicle-motion';
export type { FlightIntent } from './vehicle-motion';
import type { WeatherPreset } from '@/contracts';

export const trafficLevels = ['off', 'low', 'normal', 'high'] as const;
export type TrafficLevel = (typeof trafficLevels)[number];
export function isTrafficLevel(value: unknown): value is TrafficLevel {
  return trafficLevels.some((level) => level === value);
}

export type StationOffset = readonly [number, number, number];

export interface FormationMember {
  readonly vehicle?: string;
  readonly offset?: StationOffset;
  readonly livery?: string;
  readonly rider?: string | null;
  readonly behavior?: string;
}

export interface FormationPlan {
  readonly id: string;
  readonly vehicle: string;
  readonly count: number;
  readonly includePlayer?: boolean;
  readonly pattern?: string;
  readonly spacingM?: number;
  readonly parent?: string;
  readonly offset?: StationOffset;
  readonly members?: readonly FormationMember[];
  readonly mode?: 'track' | 'wingman';
  readonly behavior?: string;
  readonly livery?: string;
  readonly rider?: string | null;
}

export const maneuvers = ['rejoin', 'depart', 'orbit', 'dive', 'climb', 'wave', 'trigger'] as const;
export type Maneuver = (typeof maneuvers)[number];

export interface AirspaceContext {
  readonly lat: number;
  readonly lon: number;
  readonly altitudeM: number;
  readonly headingDeg: number;
  readonly speedMps: number;
  readonly vehicle: string;
  readonly weather: WeatherPreset;
  readonly sunElevation: number;
  readonly elapsed: number;
  readonly level: Exclude<TrafficLevel, 'off'>;
  readonly seed: number;
}

export interface BehaviorContext {
  readonly self: Readonly<MotionPose>;
  readonly leader: Readonly<MotionPose>;
  readonly station: Readonly<MotionPose>;
  readonly age: number;
  readonly dt: number;
  readonly intent: FlightIntent;
}

export interface FlightBehavior {
  guide(context: BehaviorContext): FlightIntent;
  dispose?(): void;
}

export interface BehaviorSpec {
  create(seed: number): FlightBehavior;
}

export interface FormationSpec {
  slot(index: number, count: number, spacingM: number): StationOffset;
}

export interface EncounterPlan {
  readonly vehicle: string;
  readonly kind: 'cross' | 'escort';
  readonly count?: number;
  readonly pattern?: string;
  readonly behavior?: string;
  readonly livery?: string;
  readonly rider?: string | null;
  readonly durationS?: number;
}

export interface WorldEventSpec {
  readonly cooldownS: number;
  encounter(context: AirspaceContext): EncounterPlan | undefined;
}

export interface TrafficTrack extends FlightIntent {
  readonly id: string;
  readonly vehicle: string;
  readonly lat: number;
  readonly lon: number;
  readonly livery?: string;
}

export interface TrafficProvider {
  sample(context: AirspaceContext): readonly TrafficTrack[];
}

export interface AirspaceExtensions {
  readonly formations: Readonly<Record<string, FormationSpec>>;
  readonly behaviors: Readonly<Record<string, BehaviorSpec>>;
  readonly worldEvents: Readonly<Record<string, WorldEventSpec>>;
  readonly trafficProviders: Readonly<Record<string, TrafficProvider>>;
}

export interface ContactReport {
  readonly id: string;
  readonly vehicle: string;
  readonly source: 'formation' | 'encounter' | 'traffic';
  readonly mode: string;
  readonly distanceM: number;
  readonly pose: Readonly<MotionPose>;
  readonly visible: boolean;
  readonly inFrame: boolean;
}

export interface AirspaceControls {
  setTraffic(level: TrafficLevel, seed?: number): void;
  getTraffic(): TrafficLevel;
  setFormations(plans: readonly FormationPlan[]): Promise<void>;
  actorCommand(id: string, command: Maneuver): boolean;
  watchActor(id: string | null, view?: 'chase' | 'cockpit' | 'group'): void;
  getAirspace(): {
    elapsed: number;
    trafficSeed: number;
    contacts: ContactReport[];
    virtual: number;
    watching: string | null;
  };
}
