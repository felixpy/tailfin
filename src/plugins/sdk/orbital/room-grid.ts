export const roomGrid = {
  nx: 63,
  ny: 29,
  nz: 65,
  pitch: 0.108,
  firstY: 0.046,
  version: 1,
  key: [6.1, 5, -10],
  solar: { tint: 0xffe4bc, intensity: 5.7 },
  earth: [1.37, 1.994, 2.71],
} as const;

const { nx, ny, nz, version } = roomGrid;
export const gridHeader = [84, 70, 67, 56, version, nx, ny, nz];
export const gridBytes = nx * ny * nz * 8;

const slice = nx * ny * 4;
export function predictRoom(field: Uint8Array, i: number) {
  const previous = field[i - 4]!;
  const behind = i < slice + 4 ? previous : field[i - slice]!;
  const diagonal = i < slice + 4 ? previous : field[i - slice - 4]!;
  return (
    previous +
    behind -
    Math.min(Math.max(previous, behind), Math.max(Math.min(previous, behind), diagonal))
  );
}

export function restoreRoomGrid(bytes: Uint8Array) {
  if (bytes.length !== gridBytes + gridHeader.length || gridHeader.some((v, i) => bytes[i] !== v))
    return;
  const field = bytes.subarray(gridHeader.length);
  for (let i = 4; i < field.length; i++) field[i] = field[i]! + predictRoom(field, i);
  for (let i = 0; i < field.length; i += 4) {
    const green = field[i + 1]! - 128;
    field[i] = field[i]! + green;
    field[i + 2] = field[i + 2]! + green;
  }
  return field;
}
