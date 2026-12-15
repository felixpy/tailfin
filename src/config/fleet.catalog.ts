import { PISTON_AUDIO, TURBOFAN_AUDIO, type AudioProfile } from './audio-profiles';
import { HEAVY_CAMERA, LIGHT_CAMERA, resolveCamera, type CameraProfile } from './camera-profiles';
import { AIRCRAFT_NODES } from './cirrus-nodes';
import { HEAVY_CRUISE, LIGHT_CRUISE, type FlightProfile } from './flight-profiles';
import type { LiveryId } from './liveries.catalog';
import type { CameraMode } from '@/contracts';

export interface AircraftDefinition {
  readonly manufacturer: string;
  readonly model: string;
  readonly tag: string;
  readonly family: 'piston' | 'widebody' | null;
  readonly span: number;
  readonly retractableGear: boolean;
  readonly liveries: readonly [LiveryId, ...LiveryId[]];
  readonly art: string;
  readonly motion: FlightProfile;
  readonly camera: CameraProfile;
  readonly audio: AudioProfile;
  readonly effects: {
    readonly shadowHalfExtentM: number;
    readonly wingLights: {
      readonly rightM: number;
      readonly upM: number;
      readonly aftM: number;
    } | null;
  };
  readonly assets: {
    readonly model: string;
    readonly textures: Readonly<Record<string, string>>;
    readonly requiredNodes: readonly string[];
  };
}

const SR22T = 'aircraft/sr22t';
const A350 = 'aircraft/a350-1000';
const cirrusTexture = <Name extends string>(name: Name) =>
  `${SR22T}/textures/${name}.webp` as const;

export const FLEET = {
  sr22t: {
    manufacturer: 'Cirrus',
    model: 'SR22T G7',
    tag: 'N227SR',
    family: 'piston',
    span: 11.67,
    retractableGear: false,
    liveries: ['cobalt', 'glacier', 'meridian'],
    art: SR22T,
    motion: LIGHT_CRUISE,
    camera: LIGHT_CAMERA,
    audio: PISTON_AUDIO,
    effects: { shadowHalfExtentM: 7, wingLights: { rightM: 5.84, upM: 0.15, aftM: 0 } },
    assets: {
      model: `${SR22T}/cirrus-sr22t.glb`,
      textures: {
        fuselageColor: cirrusTexture('fuselage_color'),
        fuselageNormal: cirrusTexture('fuselage_normal'),
        fuselageArm: cirrusTexture('fuselage_arm'),
        propBlur: cirrusTexture('prop_blur'),
        cockpitColor: cirrusTexture('cockpit_color'),
        cockpitNormal: cirrusTexture('cockpit_normal'),
        cockpitArm: cirrusTexture('cockpit_arm'),
      },
      requiredNodes: Object.values(AIRCRAFT_NODES),
    },
  },
  'a350-1000': {
    manufacturer: 'Airbus',
    model: 'A350-1000',
    tag: 'N350FX',
    family: 'widebody',
    span: 64.75,
    retractableGear: true,
    liveries: ['midnight', 'glacier', 'meridian'],
    art: A350,
    motion: HEAVY_CRUISE,
    camera: HEAVY_CAMERA,
    audio: TURBOFAN_AUDIO,
    effects: { shadowHalfExtentM: 42, wingLights: { rightM: 30.405, upM: 3.12, aftM: 6.994 } },
    assets: {
      model: `${A350}/a350-1000.glb`,
      textures: {},
      requiredNodes: [
        'Airframe',
        'FlightDeck',
        'Pilot_Eye_Anchor',
        'Rotor_L',
        'Rotor_R',
        'JetFlapL1',
        'JetFlapL2',
        'JetFlapR1',
        'JetFlapR2',
        'JetRollL3',
        'JetRollL4',
        'JetRollR3',
        'JetRollR4',
        'JetPitchL',
        'JetPitchR',
        'JetYaw',
        'WheelWells',
        'DoorNoseL',
        'DoorNoseR',
        'DoorNoseLegL',
        'DoorNoseLegR',
        'DoorMainL',
        'DoorMainR',
        'DoorMainLegL',
        'DoorMainLegR',
      ],
    },
  },
} as const satisfies Record<string, AircraftDefinition>;

export type AircraftId = keyof typeof FLEET;
export const DEFAULT_AIRCRAFT: AircraftId = 'sr22t';

export function cockpitView(id: AircraftId | null, mode: CameraMode) {
  return id !== null && mode === 'cockpit' ? FLEET[id].camera.cockpit : null;
}

export function supportsCamera(id: AircraftId, mode: CameraMode): boolean {
  return resolveCamera(FLEET[id].camera, mode) === mode;
}

export function aircraftName(id: AircraftId) {
  const { manufacturer, model } = FLEET[id];
  return manufacturer + ' ' + model;
}
