import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync, inflateSync } from 'node:zlib';

const folder = process.argv[2];
if (!folder)
  throw new Error('Usage: node studio/pool/pack-marble.mjs <source-directory> [--check]');
const size = 1024;

function map(suffix, hash) {
  const name = 'marble_01_' + suffix + '_1k.png';
  const file = readFileSync(join(folder, name));
  assert.equal(createHash('sha256').update(file).digest('hex'), hash, 'Unexpected source ' + name);
  const bytes = file[25] === 2 ? 3 : 2;
  const row = size * bytes;
  const chunks = [];
  for (let pos = 8; pos < file.length;) {
    const n = file.readUInt32BE(pos);
    if (file.toString('ascii', pos + 4, pos + 8) === 'IDAT')
      chunks.push(file.subarray(pos + 8, pos + 8 + n));
    pos += n + 12;
  }
  const stream = inflateSync(Buffer.concat(chunks));
  assert.equal(stream.length, (row + 1) * size);
  const raw = Buffer.alloc(row * size);
  for (let y = 0, i = 0, j = 0; y < size; ++y) {
    const filter = stream[j++];
    for (let x = 0; x < row; ++x) {
      const a = x < bytes ? 0 : raw[i - bytes];
      const b = y ? raw[i - row] : 0;
      const c = y && x >= bytes ? raw[i - row - bytes] : 0;
      const pa = Math.abs(b - c),
        pb = Math.abs(a - c),
        pc = Math.abs(a + b - 2 * c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const prediction =
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? (a + b) >> 1
                : paeth;
      raw[i++] = stream[j++] + prediction;
    }
  }
  return bytes === 3 ? (i, c = 0) => raw[3 * i + c] / 255 : (i) => raw.readUInt16BE(2 * i) / 65535;
}
const color = map('diff', '3dca2e4d474d2be25efb41c0fdc6f3c62121fb6a6cd56bce8b85e2970e58cda1');
const rough = map('rough', '0311debbf570016b658d09b1a7190493520cf50a033168dd260629bb86fedbe4');
const normal = map('nor_gl', 'fc704b82aaff2634ebadd1939c8e675cd6cc8280953c1d28db7f66b4c6b6dbab');
const height = map('disp', '4bce4fc17d1e17abadb4041d856524039d1f772b3b7ed1bdc93d5ecebd00982a');

function seams(vertical, lo, hi, count) {
  const response = new Float32Array(size);
  for (let axis = 0; axis < size; ++axis) {
    const previous = (axis + size - 1) % size;
    let gradient = 0;
    for (let j = lo; j < hi; ++j) {
      const i = vertical ? j * size + axis : axis * size + j;
      const before = vertical ? j * size + previous : previous * size + j;
      gradient += Math.abs(height(i) - height(before));
    }
    response[axis] = gradient / (hi - lo);
  }
  const cuts = [];
  for (let j = 0; j < count; ++j) {
    let peak = 0;
    for (let i = 1; i < size; ++i) if (response[i] > response[peak]) peak = i;
    assert(response[peak] > 0.01);
    cuts.push(peak);
    for (let i = -16; i <= 16; ++i) response[(peak + i + size) % size] = 0;
  }
  return cuts.toSorted((a, b) => a - b);
}
const rows = seams(false, 0, size, 4);
const columns = rows.map((end, j) =>
  seams(true, (rows[j - 1] ?? 0) + 12, end - 12, j === 3 ? 4 : 3),
);
function span(at, joints) {
  const end = joints.findIndex((j) => j > at);
  const a = end === 0 ? joints.at(-1) - size : end === -1 ? joints.at(-1) : joints[end - 1];
  const b = end === -1 ? size + joints[0] : joints[end];
  return [end === -1 ? 0 : end, Math.min(at - a, b - at)];
}
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const source = new Float32Array(size * size * 4);
const weight = new Float32Array(size * size);
const centers = Array.from({ length: 16 }, () => [0, 0, 0, 0, 0]);
const ids = new Uint8Array(size * size);
for (let y = 0; y < size; ++y) {
  const [row, dy] = span(y, rows);
  for (let x = 0; x < size; ++x) {
    const [column, dx] = span(x, columns[row]);
    const t = Math.min(1, (Math.min(dx, dy, x, size - 1 - x) - 11) / 16);
    if (t <= 0) continue;
    const raw = y * size + x;
    const i = (size - 1 - y) * size + x;
    const z = 2 * normal(raw, 2) - 1;
    const light =
      0.2126 * linear(color(raw)) + 0.7152 * linear(color(raw, 1)) + 0.0722 * linear(color(raw, 2));
    weight[i] = t * t * (3 - 2 * t);
    source[i * 4] = light;
    source[i * 4 + 1] = rough(raw);
    source[i * 4 + 2] = (normal(raw) - 0.5) / z;
    source[i * 4 + 3] = (normal(raw, 1) - 0.5) / z;
    const id = row * 4 + column;
    ids[i] = id;
    const mean = centers[id];
    for (let c = 0; c < 4; ++c) mean[c] += source[4 * i + c];
    mean[4]++;
  }
}
for (const mean of centers) if (mean[4]) for (let c = 0; c < 4; ++c) mean[c] /= mean[4];

const field = new Float32Array(size * size * 4);
const offsets = [
  [0, 0],
  [137, 109],
  [0, 109],
  [137, 0],
  [size - 137, 109],
  [size - 137, 0],
];
for (let y = 0; y < size; ++y)
  for (let x = 0; x < size; ++x) {
    const p = (y * size + x) * 4;
    let left = 1;
    for (const [u, v] of offsets) {
      const i = ((y + v) % size) * size + ((x + u) % size);
      const blend = left * weight[i];
      if (!blend) continue;
      const mean = centers[ids[i]];
      field[p] += (blend * source[i * 4]) / mean[0];
      for (let c = 1; c < 4; ++c) field[p + c] += blend * (source[i * 4 + c] - mean[c]);
      left -= blend;
      if (left === 0) break;
    }
    if (left !== 0) throw new Error('Source gap at ' + x + ',' + y);
  }

function encode(side, gain) {
  const pixels = side * side;
  const step = size / side;
  const bytes = Buffer.alloc(8 + 4 * pixels);
  bytes.write('TFM1');
  bytes.writeUInt16LE(side, 4);
  bytes.writeUInt16LE(side, 6);
  const center = [0, 128, 128, 128];
  for (let y = 0; y < side; y++) {
    const low = y * step,
      high = (y + 1) * step;
    for (let x = 0; x < side; x++) {
      const left = x * step,
        right = (x + 1) * step;
      const sample = [0, 0, 0, 0];
      for (let j = Math.floor(low); j < high; ++j) {
        const dy = Math.min(j + 1, high) - Math.max(low, j);
        for (let i = Math.floor(left); i < right; ++i) {
          const dx = Math.min(i + 1, right) - Math.max(left, i);
          const w = (dy * dx) / (step * step);
          for (let c = 0; c < 4; ++c) sample[c] += w * field[(j * size + i) * 4 + c];
        }
      }
      for (let c = 0; c < 4; ++c)
        bytes[8 + c * pixels + y * side + x] = Math.round(
          Math.max(0, Math.min(255, center[c] + gain[c] * sample[c])),
        );
    }
  }
  return bytes;
}

const bytes = encode(768, [220, 255 / 0.48, 382.5, 382.5]);
const file = new URL('../../src/plugins/sdk/pool/marble.bin', import.meta.url);
const check = process.argv.includes('--check');
const packed = check ? readFileSync(file) : gzipSync(bytes, { level: 9 });
assert(packed.length < 850000, 'Marble texture exceeds the transfer budget');
if (check) assert(gunzipSync(packed).equals(bytes), 'Marble texture changed');
else writeFileSync(file, packed);
console.log('768 × 768,', packed.length, 'bytes');
