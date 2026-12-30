import type { CharacterButton, HabitatStatus, Viewpoint } from './expedition';
import type { AirMotion, RunResult, RunView } from './challenges/catalog';
import type { VoiceId } from '@/config/character-voices';
import type { VehicleSound } from '@/config/vehicle-audio';
import type { AircraftCommand } from '@/config/fleet.catalog';

export interface LocalizedText {
  readonly en: string;
  readonly [locale: string]: string;
}

export interface ActionChoice {
  readonly axis: 'roll' | 'pitch';
  readonly label: LocalizedText;
  readonly options: readonly [LocalizedText, LocalizedText];
  readonly selected: 0 | 1;
}

export interface ActionPrompt {
  readonly passive?: boolean;
  readonly label: LocalizedText;
  readonly detail?: LocalizedText;
  readonly gamepadDetail?: LocalizedText;
  readonly choices?: readonly ActionChoice[];
  readonly altitudeM?: number;
  readonly dropM?: number;
  readonly maxSpeedMps?: number;
  readonly speedMps?: number;
  readonly distanceM?: number;
}

export interface ActionResult {
  readonly exit: 0 | 1;
  readonly wingsuit: boolean;
  readonly durationS: number;
  readonly dropM: number;
  readonly distanceM: number;
  readonly maxSpeedMps: number;
  readonly deploymentM: number | null;
  readonly deploymentS?: number;
  readonly profile?: readonly (readonly [elapsedSeconds: number, aglMeters: number])[];
  readonly automatic: boolean;
}

export interface Outfit {
  readonly suit: string;
  readonly helmet: string;
  readonly pack: string;
  readonly canopy: string;
  readonly swimsuit?: string;
  readonly goggles?: string;
  readonly wetsuit?: string;
  readonly mask?: string;
  readonly fins?: string;
}

export interface Profile {
  readonly name: string;
  readonly characterId?: import('./characters').CharacterId;
  readonly voiceId?: VoiceId;
  readonly outfit: Required<Outfit> & Readonly<Record<string, string>>;
}

export interface ExperienceSpec {
  readonly id: string;
  readonly title: LocalizedText;
  readonly description: LocalizedText;
  readonly image: string;
  readonly category: LocalizedText;
}

export interface ExperienceView {
  readonly id: number;
  readonly label: LocalizedText;
}

export interface AircraftActionStatus {
  readonly atReturnDoor?: boolean;
  readonly challenge?: RunView;
  readonly rhythm?: import('./challenges/rhythm').RhythmView;
  readonly resting?: boolean;
  readonly lastRun?: RunResult;
  readonly aerial?: AirMotion;
  readonly fellFromBar?: boolean;
  readonly returnExperience?: 'swing';
  readonly swingArc?: { readonly angle: number; readonly trim: number; readonly pass: number };
  readonly travelM?: number;
  readonly overlook?: 'panorama' | 'lounge' | 'cloudDeck' | 'tea';
  readonly habitat?: HabitatStatus;
  readonly perspective?: Viewpoint;
  readonly perspectiveAction?: LocalizedText;
  readonly stroke?: import('./water-sports').Stroke;
  readonly pool?: import('./water-sports').PoolControls;
  readonly experiences?: readonly ExperienceSpec[];
  readonly activeExperience?: string;
  readonly destination?: string;
  readonly destinations?: readonly {
    id: string;
    code: string;
    altitudeM: number;
    durationS: number;
    name: LocalizedText;
    image: string;
  }[];
  readonly transferReady?: boolean;
  readonly transitioning?: boolean;
  readonly diveForm?: import('./water-sports').DiveForm;
  readonly diveStage?: import('./water-sports').DiveStage;
  readonly divePoints?: number;
  readonly diveCompletion?: number;
  readonly releaseIn?: number;
  readonly releaseWindow?: number;
  readonly diveTiming?: import('./water-sports').DiveTiming;
  readonly trimDeg?: number;
  readonly diveScore?: number;
  readonly entryErrorDeg?: number;
  readonly canJump?: boolean;
  readonly smoke?: boolean;
  readonly swingSpeedMps?: number;
  readonly trampoline?: {
    bounces: number;
    flips: number;
    twists: number;
    steps: number;
    wallKicks: number;
    wallSteps?: number;
    poses?: number;
    figure?: string;
    heightM: number;
    maxHeightM: number;
    landed: boolean;
    atExit: boolean;
    score: number;
  };
  readonly swingPeakDeg?: number;
  readonly recoveryMissM?: number;
  readonly depthM?: number;
  readonly maxDepthM?: number;
  readonly views?: readonly ExperienceView[];
  readonly activeView?: number;
  readonly phase?: string;
  readonly wingsuit?: boolean;
  readonly atWindow?: boolean;
  readonly canDeploy?: boolean;
  readonly prompt?: ActionPrompt;
  readonly result?: ActionResult;
  readonly command?: AircraftCommand;
  readonly busy: boolean;
  readonly following: boolean;
  readonly elapsedSeconds: number;
}

export function photoAction(status?: AircraftActionStatus | null) {
  if (
    status?.transitioning ||
    status?.result ||
    status?.destinations?.length ||
    status?.habitat?.floor
  )
    return;
  return status?.following && status.activeExperience ? 'frame' : 'capture';
}

export type HoldMovement = (
  direction: 'forward' | 'rise' | 'dive' | import('./challenges/rhythm').Direction,
) => (() => void) | undefined;

export interface AircraftActionControls {
  triggerAircraftAction(): boolean;
  holdMovement?: HoldMovement;
  characterButton?: CharacterButton;
  startExperience?(id: string): boolean;
  chooseDestination?(id: string): boolean;
  selectExperienceView?(id: number): boolean;
  endExperience?(): void;
  onExperienceMenu?(listener: () => void): () => void;
  getOutfit?(): Outfit;
  setOutfit?(outfit: Outfit): boolean;
  getProfile?(): Profile;
  setProfile?(profile: Profile): boolean;
  getAircraftAction(): AircraftActionStatus | null;
  selectActionOption(axis: ActionChoice['axis'], index: 0 | 1): boolean;
  setActionCamera(enabled: boolean): void;
}

export type AircraftActionSound = AirdropSound | LaunchSound | VehicleSound;

export interface LaunchSound {
  readonly kind: 'launch';
  readonly time: number;
  readonly distanceM: number;
  readonly rangeM: number;
  readonly pan: number;
  readonly restoring: boolean;
}

export interface AirdropSound {
  readonly kind: 'airdrop';
  readonly time: number;
  readonly distanceM: number;
  readonly loads: readonly {
    readonly age: number;
    readonly distanceM: number;
    readonly pan: number;
  }[];
}
