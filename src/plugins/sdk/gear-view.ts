import type { Vector3, Object3D } from 'three/webgpu';
import type { VehicleContext } from './index';
import type { GearPart } from '@/gameplay/wardrobe';

export interface GearFrame {
  target: Vector3;
  yaw: number;
  pitch: number;
  pitchRange?: readonly [number, number];
  width: number;
  height: number;
}
export interface GearModel {
  root: Object3D;
  focus(part: GearPart): GearFrame;
  update(seconds: number): void;
}
export type GearFactory = (ctx: VehicleContext) => GearModel;
