import { Vector3 } from 'three/webgpu';

export const MOON_DIRECTION = new Vector3(-0.53, 0.29, -0.795).normalize();

export type OrbitImagerySource = (
  z: number,
  x: number,
  y: number,
  night?: boolean,
) => Promise<ImageBitmap | HTMLCanvasElement | null>;

export interface OrbitView {
  lat: number;
  lon: number;
  interior: boolean;
  local?: boolean;
  imagery?: OrbitImagerySource;
}
