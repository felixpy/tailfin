import type { AircraftId, RiderId } from '@/config/fleet.catalog';
import type { GearPart, GearSubject, Outfit } from '@/gameplay/wardrobe';
import type { VehicleFinish } from '@/config/liveries.catalog';

export type InspectionView = 'rider' | 'overview' | 'profile' | 'tail' | 'above';
export interface FinishPreview {
  paint(finish: VehicleFinish): void;
  pose(view: InspectionView): void;
  orbit(deltaX: number, deltaY: number): void;
  zoom(factor: number): void;
  dispose(): void;
}

export interface GearPreview {
  paint(outfit: Outfit): void;
  focus(part: GearPart): void;
  orbit(dx: number, dy: number): void;
  zoom(factor: number): void;
}

export interface RiderSelectionOptions {
  readonly persist?: boolean;
  readonly signal?: AbortSignal;
}

export interface HangarControls {
  setAircraft(id: AircraftId): Promise<void>;
  getRider(id: AircraftId): RiderId | null;
  setRider(
    id: AircraftId,
    rider: RiderId | null,
    options?: RiderSelectionOptions,
  ): Promise<boolean>;
  getFinish(id: AircraftId): VehicleFinish;
  applyFinish(id: AircraftId, finish: VehicleFinish): boolean;
  getAircraftCover(id: AircraftId, signal: AbortSignal): Promise<string | undefined>;
  inspectGear?(
    kit: GearSubject,
    canvas: HTMLCanvasElement,
    signal: AbortSignal,
  ): Promise<GearPreview | undefined>;
  inspectAircraft(
    id: AircraftId,
    canvas: HTMLCanvasElement,
    signal: AbortSignal,
  ): Promise<FinishPreview | undefined>;
}
