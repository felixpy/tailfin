import * as T from 'three/webgpu';

const texels = 256 * 256;
export function decodeLuggage(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x54464231) throw new Error('Invalid orbit luggage');
  const n = view.getUint16(4, true),
    count = view.getUint16(6, true);
  const seatCount = view.getUint16(8, true),
    seatFaces = view.getUint16(10, true);
  const colors = view.getUint16(12, true);
  const x = view.getFloat32(14, true),
    z = view.getFloat32(22, true);
  let cursor = 26;
  function read(length: number) {
    const start = cursor;
    cursor += length;
    if (cursor > bytes.length) throw new Error('Truncated luggage asset');
    return bytes.subarray(start, cursor);
  }
  function columns(rows: number, width: number) {
    const values = new Uint16Array(rows * width);
    const data = read(rows * width * 2);
    for (let c = 0; c < width; c++) {
      let last = 0;
      for (let i = 0; i < rows; i++) {
        const at = 2 * c * rows + i;
        last += data[at]! | (data[at + rows]! << 8);
        values[i * width + c] = last;
      }
    }
    return values;
  }
  const palette = read(colors * 6);
  const values = columns(n, 5);
  const offsets = new Int16Array(values.buffer);
  const indices = columns(count, 3);
  const ids = read(n);
  const ao = read(n);
  const pad = new Float32Array(read(seatCount * 12).slice().buffer);
  const triangles = new Uint16Array(read(seatFaces * 6).slice().buffer);
  const shade = read(192 * 224);
  const terry = read(texels),
    nylon = read(texels);
  if (
    cursor !== bytes.length ||
    indices.some((i) => i >= n) ||
    ids.some((i) => i >= colors) ||
    triangles.some((i) => i >= seatCount)
  )
    throw new Error('Invalid luggage geometry');
  const paletteRgb = Array.from({ length: colors }, (_, i) =>
    new T.Color().setRGB(
      palette[i * 6]! / 255,
      palette[i * 6 + 1]! / 255,
      palette[i * 6 + 2]! / 255,
      T.SRGBColorSpace,
    ),
  );
  const positions = new Float32Array(n * 3),
    uvs = new Float32Array(n * 2),
    pigment = new Float32Array(n * 3);
  const finish = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    positions[i * 3] = x + offsets[i * 5]! / 32768;
    positions[i * 3 + 1] = Math.max(0, offsets[i * 5 + 2]! / 32768);
    positions[i * 3 + 2] = z - offsets[i * 5 + 1]! / 32768;
    uvs[2 * i] = (values[i * 5 + 3]! - 256) / 50000;
    uvs[2 * i + 1] = (values[i * 5 + 4]! - 256) / 50000;
    const color = ids[i]!;
    paletteRgb[color]!.toArray(pigment, i * 3);
    finish[i * 4] = palette[color * 6 + 3]!;
    finish[i * 4 + 1] = palette[color * 6 + 4]!;
    finish[i * 4 + 2] = palette[color * 6 + 5]! * 85;
    finish[i * 4 + 3] = ao[i]!;
  }
  const seatUV = new Float32Array(seatCount * 2);
  for (let i = 0; i < seatCount; i++) {
    const u = pad[3 * i]!,
      v = pad[3 * i + 1]!;
    seatUV[2 * i] = u / 0.768 + 0.5;
    seatUV[2 * i + 1] = v / 0.896 + 0.5;
    pad[3 * i] = x + u;
    pad[3 * i + 1] = 0.0015;
    pad[3 * i + 2] = z - v;
  }
  return { positions, uvs, pigment, finish, indices, seatUV, pad, triangles, shade, terry, nylon };
}

export type LuggageData = ReturnType<typeof decodeLuggage>;
