export const station = {
  hatch: 3.16,
  corridor: 4,
  hall: 7.5,
  gallery: 13,
  liftX: 5.5,
  liftEnd: 16.75,
} as const;
export type Footprint = { x: number; z: number; w: number; d: number; r: number };
export function block(x: number, z: number, w: number, d: number, r = 0): Footprint {
  return { x, z, w, d, r };
}
export function span(x1: number, z1: number, x2: number, z2: number): Footprint {
  return block((x1 + x2) / 2, (z1 + z2) / 2, x2 - x1, z2 - z1);
}

export const seats = [-1, 1].map((side) => block(8.85 * side, 10.25, 1.45, 3.2, 0.26));
export const archStations = [4.34, 5.803, 7.246];
export const doorLeaf = { card: 0.784, lift: 1.236, retracted: 0.99 } as const;

function jambs(x: number, z: number, half: number) {
  return [-1, 1].flatMap((side) => [
    block(x + side * (half + 0.105), z, 0.31, 0.49, 0.042),
    block(x + side * (half + 0.079), z, 0.17, 0.588, 0.008),
  ]);
}

const passage = [-1, 1].flatMap((side) => [
  block(side * 1.707, 5.72, 0.131, 3.587, 0.014),
  ...archStations.map((z) => block(side * 1.636, z, 0.217, 0.16, 0.031)),
]);
const rear = 13.036 - 0.2345;
const rail = 10.087 - 0.2745;
export const lobby = [
  ...jambs(0, 3.86, 0.76),
  ...passage,
  span(-12, 3.44, -0.8, 4.03),
  span(0.8, 3.44, 12, 4.03),
  span(-12, 4, -1.7005, 7.62),
  span(1.7005, 4, 12, 7.62),
  span(-12, 7, -1.831, 7.7165),
  span(1.831, 7, 12, 7.7165),
  span(-12, 7, -rail, 13.5),
  span(rail, 7, 12, 13.5),
  ...seats.map(({ x, z }) => block(Math.sign(x) * 9.814, z, 0.18, 4.35, 0.09)),
  span(-12, rear, 4.28, 14),
  span(6.72, rear, 12, 14),
  ...jambs(station.liftX, 13.055, 1.22),
  span(-12, 13, 3.7935, 18),
  span(7.1475, 13, 12, 18),
  span(3.7, station.liftEnd - 0.2345, 7.3, 18),
  ...seats,
  block(0, 12.47, 4.712, 0.958, 0.041),
];

export interface Screen {
  card: number;
  lift: number;
}
export type SlidingWall = Footprint & { openingX?: number };
export function slidingWalls(doors: Screen, roomZ: number) {
  const walls: SlidingWall[] = [];
  function passenger(x: number, z: number, width: number, open: number) {
    if (open >= doorLeaf.retracted) return;
    for (const side of [-1, 1]) {
      const panel = block(x + side * width * (0.5 + open), z, width, 0.204);
      walls.push({ ...panel, openingX: x });
    }
  }
  passenger(0, roomZ, doorLeaf.card, doors.card);
  passenger(station.liftX, station.gallery, doorLeaf.lift, doors.lift);
  return walls;
}
