import type { Point, ShipId } from './spec';

export interface MonitorView {
  readonly eye: Point;
  readonly target: Point;
  readonly fov: number;
  readonly code: 'WIDE' | 'FWD' | 'DRIVE' | 'DOME' | 'DOWN';
}

export const bridgeCameras: Record<ShipId, readonly MonitorView[]> = {
  'sky-gate': [
    { code: 'WIDE', eye: [-7920, 4450, -9560], target: [305, -446, -1070], fov: 33 },
    { code: 'FWD', eye: [295, 1425, -3870], target: [-550, 978, -1920], fov: 35 },
    { code: 'DRIVE', eye: [3050, 802, -2350], target: [2150, 477, -1160], fov: 44 },
    { code: 'DOWN', eye: [-248, -649, -3550], target: [-315, -1685, -2010], fov: 64 },
  ],
  corona: [
    { code: 'WIDE', eye: [2010, 1675, 3350], target: [216, -94, 318], fov: 31 },
    { code: 'FWD', eye: [201, 75, -1705], target: [-32, 31, -1604], fov: 33 },
    { code: 'DRIVE', eye: [555, 52, -1715], target: [636, -11, -1488], fov: 36 },
    { code: 'DOWN', eye: [-911, 104, 387], target: [-891, -308, 771], fov: 61 },
  ],
  nadir: [
    { code: 'WIDE', eye: [1130, 1630, -1550], target: [59, 417, -81], fov: 53 },
    { code: 'FWD', eye: [126, 887, -1035], target: [-19, 845, -913], fov: 35 },
    { code: 'DOME', eye: [752, 1335, 814], target: [-55, 1021, 205], fov: 39 },
    { code: 'DOWN', eye: [185, 318, -113], target: [135, -166, 50], fov: 57 },
  ],
};
