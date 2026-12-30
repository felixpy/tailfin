import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const folder = process.argv[2];
if (!folder)
  throw new Error('Usage: node studio/pool/pack-walnut.mjs <source-directory> [--check]');

const side = 1024;
const width = Math.round((side * 0.46) / (2.12 / 2));
const pixels = width * side;
const start = (side - width) / 2;
const seam = 10;

function map(suffix, digest) {
  const name = 'european_walnut_veneer_05_' + suffix + '_1k.png';
  const input = readFileSync(join(folder, name));
  assert.equal(
    createHash('sha256').update(input).digest('hex'),
    digest,
    'Unexpected source ' + name,
  );
  const rgb = execFileSync('magick', ['png:-', '-depth', '16', '-endian', 'MSB', 'rgb:-'], {
    input,
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(rgb.length, side * side * 6);
  return (i, channel = 0) => rgb.readUInt16BE((3 * i + channel) * 2) / 65535;
}

const color = map('diff', '3db472873ff31937ca9e489cc461fbed34ea7bbaa722c73232994c9c546c2c9d');
const rough = map('rough', 'fc8b2ca33173db9f388f5b93dad1aa2952210520642805b4859a5d98f94cf39f');
const normal = map('nor_gl', '513025d4c0374210737995174f7a14abfe401947a4d32fb0526fd55eac34d20e');
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function sample(i) {
  const light =
    0.2126 * linear(color(i)) + 0.7152 * linear(color(i, 1)) + 0.0722 * linear(color(i, 2));
  const z = normal(i, 2) * 2 - 1;
  assert(z > 0);
  return [light, rough(i), (normal(i, 1) - 0.5) / z, (normal(i) - 0.5) / z];
}

const planes = new Float32Array(pixels * 4);
const mean = [0, 0, 0, 0];
for (let y = 0; y < side; ++y) {
  for (let x = 0; x < width; ++x) {
    const offset = (side - 1 - start - x) * side + y;
    const value = sample(offset);
    if (x < seam) {
      const adjacent = sample(offset - width * side);
      const t = x / seam;
      const blend = t * t * (3 - 2 * t);
      for (let c = 0; c < 4; ++c) value[c] = value[c] * blend + adjacent[c] * (1 - blend);
    }
    for (let c = 0; c < 4; ++c) {
      planes[c * pixels + y * width + x] = value[c];
      mean[c] += value[c] / pixels;
    }
  }
}

const center = [211, 133.5, 127.5, 127.5];
const gain = [211 / mean[0], 255 / 0.48, 255, 255];
const bytes = Buffer.alloc(8 + 4 * pixels);
bytes.write('TFW1');
bytes.writeUInt16LE(width, 4);
bytes.writeUInt16LE(side, 6);
for (let c = 0; c < 4; ++c) {
  const previous = new Uint8Array(width);
  for (let i = 0; i < pixels; ++i) {
    const at = c * pixels + i;
    const v = center[c] + (planes[at] - mean[c]) * gain[c];
    const encoded = Math.round(Math.max(0, Math.min(255, v)));
    bytes[8 + at] = (encoded - previous[i % width]) & 255;
    previous[i % width] = encoded;
  }
}
const file = new URL('../../src/plugins/sdk/pool/walnut.bin', import.meta.url);
const check = process.argv.includes('--check');
const packed = check ? readFileSync(file) : gzipSync(bytes, { level: 9 });
if (check) assert(gunzipSync(packed).equals(bytes), 'Walnut texture changed');
else writeFileSync(file, packed);
console.log(width, side, packed.length, 'bytes');
