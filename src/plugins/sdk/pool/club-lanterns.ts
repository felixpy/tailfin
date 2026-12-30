import { transoms } from './vault-plan';
import { arcade, clubFloor, hallEnd } from './gallery-plan';

export const upperPiers = [-11.8, -8.24, -4.68, -1.12, 2.44, 6, 9.56] as const;
const pitch = upperPiers[1] - upperPiers[0];
const rail = transoms[0]!;
const transom = { y: rail - 0.045, z: hallEnd + 0.157, width: 0.067 };
export const clubStrips = {
  gallery: {
    x: 8.211,
    y: clubFloor - 0.295,
    start: upperPiers[0],
    pitch,
    count: upperPiers.length - 1,
    length: 3.287,
    width: 0.088,
    flux: 2.41,
  },
  port: { ...transom, x: -5.19, length: 1.885, flux: 0.824 },
  wash: { ...transom, x: -0.61, length: 6.533, flux: 0.717 },
} as const;
export const chartLamp = { x: 6.84, y: 4.842, z: 7.80275, half: 0.263 };
export const teaLamps = {
  x: 6.687,
  y: clubFloor + 1.421,
  centers: [-6.747, -1.76, 4.968],
} as const;
export const pendants = Array.from({ length: 9 }, (_, i) => ({
  x: 3.546,
  y: 4.948,
  z: -11.2625 + 2.505 * i,
}));
interface Lantern {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly half: number;
  readonly side: boolean;
}
const fitting = (z: number, y: number, half: number): Lantern => ({
  x: arcade - 0.138,
  y,
  z,
  half,
  side: true,
});
export const readingLamps = upperPiers.map((z) => fitting(z, 4.35, 0.203));
export const poolLanterns = upperPiers.map((z) => fitting(z, 1.91, 0.224));
