import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three/webgpu';

export const waterIndex = 1.333;
export const glassIndex = 1.505;
export const laminateWidth = 1334;
export const plateThickness = 0.118;
export const glassAbsorption = [0.314, 0.059, 0.113] as const;
export const seating = 0.158;
export const bearing = 0.228;
export const skirting = 0.164;

function power(a: number, b: number) {
  return ((a - b) / (a + b)) ** 2;
}

function layer(first: number, second: number) {
  return first + ((1 - first) ** 2 * second) / Math.max(1e-8, 1 - first * second);
}

export function laminateResponse(tangent: number) {
  const k = Math.min(waterIndex, Math.max(0, tangent));
  const water = Math.sqrt(waterIndex ** 2 - k ** 2);
  const glass = Math.sqrt(glassIndex ** 2 - k ** 2);
  const air = Math.sqrt(Math.max(0, 1 - k ** 2));
  const s = power(water, glass);
  const p = power(water / waterIndex ** 2, glass / glassIndex ** 2);
  const front = 0.5 * (s + p);
  const reflected =
    k >= 1
      ? 1
      : 0.5 * (layer(s, power(glass, air)) + layer(p, power(glass / glassIndex ** 2, air)));
  const offset = plateThickness / glass;
  return { front, reflected, offset, path: offset * glassIndex };
}

export function laminateTable() {
  const data = new Uint16Array(laminateWidth * 4);
  for (let i = 0; i < laminateWidth; i++) {
    const { front, reflected, offset, path } = laminateResponse(i / 1000);
    data[4 * i] = DataUtils.toHalfFloat(front);
    data[4 * i + 1] = DataUtils.toHalfFloat(reflected);
    data[4 * i + 2] = DataUtils.toHalfFloat(offset);
    data[4 * i + 3] = DataUtils.toHalfFloat(path);
  }
  const table = new DataTexture(data, laminateWidth, 1, RGBAFormat, HalfFloatType);
  table.name = 'Pool · laminated glass transfer';
  table.minFilter = table.magFilter = LinearFilter;
  table.needsUpdate = true;
  return table;
}
