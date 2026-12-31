import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { catalogModule } from '../../scripts/catalog-module.mjs';

const root = resolve(import.meta.dirname, '../..');
const sdk = resolve(root, 'src/plugins/sdk');
const {
  module: { decodeSteel },
} = await catalogModule(root, 'plugins/sdk/pool/underwater-metal.ts');
const read = (id) => gunzipSync(readFileSync(resolve(sdk, 'pool', id + '.bin')));
const side = 192;
const bytes = side * side * 4;
const data = Buffer.alloc(8 + 3 * bytes);
data.write('TFG2');
data.writeUInt16LE(side, 4);
data.writeUInt16LE(3, 6);

function scan(name, tag) {
  const raw = read(name);
  const w = raw.readUInt16LE(4),
    h = raw.readUInt16LE(6);
  assert.equal(raw.toString('ascii', 0, 4), tag);
  assert.equal(raw.length, w * h * 4 + 8);
  const rgba = new Uint8Array(w * h * 4);
  for (let c = 0; c < 4; c++)
    for (let i = 0; i < w * h; i++) {
      const previous = name === 'walnut' && i >= w ? rgba[4 * (i - w) + c] : 0;
      rgba[4 * i + c] = raw[8 + c * w * h + i] + previous;
    }
  return { rgba, w, h };
}

function layer({ rgba, w, h }, index, transpose, center, contrast, relief) {
  const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset + 8 + bytes * index, bytes);
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const left = (i * w) / side,
        top = (j * h) / side,
        right = ((i + 1) * w) / side,
        bottom = ((j + 1) * h) / side;
      let value = 0,
        rough = 0,
        x = 0,
        y = 0;
      for (let v = Math.floor(top); v < bottom; v++)
        for (let u = Math.floor(left); u < right; u++) {
          const weight =
            ((Math.min(right, u + 1) - Math.max(left, u)) *
              (Math.min(bottom, v + 1) - Math.max(top, v)) *
              side *
              side) /
            (w * h);
          const p = (v * w + u) * 4;
          value += rgba[p] * weight;
          rough += rgba[p + 1] * weight;
          x += rgba[p + 2] * weight;
          y += rgba[p + 3] * weight;
        }
      const offset = (transpose ? i * side + j : j * side + i) * 4;
      const quantize = (v) => Math.round(v / 2) * 2;
      pixels[offset] = Math.round(205 + (value - center) * contrast);
      pixels[offset + 1] = quantize(rough + (index === 0 ? 15 : 0));
      pixels[offset + 2] = quantize(128 + ((transpose ? y : x) - 128) * relief);
      pixels[offset + 3] = quantize(128 + ((transpose ? x : y) - 128) * relief);
    }
}
layer({ rgba: decodeSteel(read('brushed-steel')), w: 512, h: 512 }, 0, false, 220, 0.94, 1.92);
layer(scan('walnut', 'TFW1'), 1, true, 211, 0.79, 1.16);
layer(scan('marble', 'TFM1'), 2, false, 220, 0.99, 1.75);
const result = gzipSync(data, { level: 9 });
writeFileSync(resolve(sdk, 'deck/gallery-finishes.bin'), result);
console.log('gallery finishes', side, side, result.length, 'bytes');
