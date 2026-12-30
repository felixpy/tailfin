export const grid = { nx: 172, ny: 86, nz: 158, pitch: 0.04, version: 2, panorama: 640 };

export function restoreField(target: Uint8Array, source: Uint8Array, radiance?: Uint8Array) {
  const { nx, ny, nz, version, panorama } = grid;
  const cells = nx * ny * nz;
  const bytes = panorama * panorama * 2;
  if (
    source.length !== cells * 2 + bytes + 8 ||
    target.length !== cells * 4 ||
    (radiance && radiance.length !== bytes) ||
    ![84, 70, 82, 77, version, nx, ny, nz].every((v, i) => source[i] === v)
  )
    return false;
  for (let i = 0; i < cells; i++) {
    const sky = source[i + 8]!;
    const lamps = source[i + 8 + cells]!;
    target[i * 4] = (sky & 15) * 17;
    target[i * 4 + 1] = (sky >> 4) * 17;
    target[i * 4 + 2] = (lamps & 15) * 17;
    target[i * 4 + 3] = (lamps >> 4) * 17;
  }
  radiance?.set(source.subarray(cells * 2 + 8));
  return true;
}
