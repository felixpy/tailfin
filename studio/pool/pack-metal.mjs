import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const size = 512;
const directory = process.argv[2];
if (!directory) throw new Error('Expected the source directory for Metal011_1K-JPG');
function read(kind) {
  const file = join(directory, 'Metal011_1K-JPG_' + kind + '.jpg');
  return execFileSync(
    'magick',
    [file, '-resize', size + 'x' + size, '-depth', '16', '-endian', 'MSB', 'rgb:-'],
    { maxBuffer: 8 * 1024 * 1024 },
  );
}
const maps = ['Color', 'Roughness', 'NormalGL', 'NormalGL'].map(read);
const pixels = size * size;
const planes = Buffer.alloc(pixels * 2);
for (const [i, source] of maps.entries()) {
  const at = (x) => source.readUInt16BE(6 * x + (i === 3 ? 2 : 0)) / 65535;
  let sum = 0,
    square = 0;
  for (let j = 0; j < pixels; j++) {
    const v = at(j);
    sum += v;
    square += v * v;
  }
  const mean = sum / pixels;
  const inv = 2.1 / Math.sqrt(square / pixels - mean * mean);
  for (let j = 0; j < pixels; j++) {
    const level = Math.max(0, Math.min(15, Math.round(7.5 + (at(j) - mean) * inv)));
    planes[j + (i >> 1) * pixels] |= level << ((i & 1) * 4);
  }
}
writeFileSync(
  new URL('../../src/plugins/sdk/pool/brushed-steel.bin', import.meta.url),
  gzipSync(planes, { level: 9 }),
);
