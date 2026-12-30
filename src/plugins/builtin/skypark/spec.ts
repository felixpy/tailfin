import type * as THREE from 'three/webgpu';
import type { VehicleContext, VehiclePose } from '@/plugins/sdk';

export type ShipId = 'sky-gate' | 'corona' | 'nadir';
export type Point = readonly [number, number, number];
export interface Exit {
  origin: Point;
  yawRad: number;
  label: string;
  zh: string;
}
export interface Layout {
  eye: Point;
  exits: readonly [Exit, Exit];
  wing: { eyeM: Point; targetM: Point; fov: number };
}
export interface ShipContext extends VehicleContext {
  id: ShipId;
  layout: Layout;
}
export interface Ship {
  exterior: THREE.Group;
  animate?(pose: VehiclePose): void;
}
export interface JumpPose {
  phase: 'deck' | 'flight' | 'opening' | 'canopy' | 'complete';
  wingsuit: boolean;
  time: number;
  deployment: number;
  pitch: number;
  turn: number;
  brake: number;
  rollRad?: number;
  rollDrive?: number;
  rollTuck?: number;
  dt: number;
}
