import type { VehicleSound } from '@/config/vehicle-audio';
import type { AircraftCommand } from '@/config/fleet.catalog';

export interface AircraftActionStatus {
  readonly command?: AircraftCommand;
  readonly busy: boolean;
  readonly following: boolean;
  readonly elapsedSeconds: number;
}

export interface AircraftActionControls {
  triggerAircraftAction(): boolean;
  getAircraftAction(): AircraftActionStatus | null;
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
