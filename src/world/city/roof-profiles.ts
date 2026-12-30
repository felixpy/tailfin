import type { Footprint } from './footprints';

export const MANSARD = { rise: 2.7, setback: 1.57 } as const;

type Plan = { eave: number; deck: number; inset: number; ridge: number; rim?: number[] };

function recessedRoof(flat: number[], width: number) {
  const n = flat.length;
  const rim: number[] = [];
  const lines: number[] = [];
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    const dx = flat[j]! - flat[i]!,
      dz = flat[j + 1]! - flat[i + 1]!;
    const d = Math.hypot(dx, dz);
    if (d < 0.1 || d > 65) return;
    lines.push(-dz / d, dx / d);
  }
  for (let i = 0; i < n; i += 2) {
    const j = (i + n - 2) % n;
    const dot = lines[i]! * lines[j]! + lines[i + 1]! * lines[j + 1]!;
    if (dot < -0.69) return;
    const t = width / (1 + dot);
    rim.push(
      flat[i]! + t * (lines[i]! + lines[j]!),
      flat[i + 1]! + t * (lines[i + 1]! + lines[j + 1]!),
    );
  }
  const side = (i: number, j: number) =>
    lines[i]! * (rim[j]! - rim[i]!) + lines[i + 1]! * (rim[j + 1]! - rim[i + 1]!);
  for (let i = 0; i < n; i += 2) {
    const k = (i + 2) % n;
    if ((rim[k]! - rim[i]!) * lines[i + 1]! - (rim[k + 1]! - rim[i + 1]!) * lines[i]! < 0.25)
      return;
    for (let j = i + 4; j < n; j += 2) {
      const l = (j + 2) % n;
      if (l === i) continue;
      if (side(i, j) * side(i, l) <= 0 && side(j, i) * side(j, k) <= 0) return;
    }
  }
  return rim;
}
function cornice(flat: number[], height: number) {
  if (height >= 14 && height <= 30 && flat.length <= 36) {
    const width = MANSARD.setback;
    const rim = recessedRoof(flat, width);
    if (rim) return { eave: height - MANSARD.rise, deck: height, inset: width, ridge: -1, rim };
  }
  return undefined;
}

export function roofContext(key: string) {
  const [zoom, col, row] = key.split('/').map(Number) as [number, number, number];
  const latitude =
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * (row + 0.5)) / 2 ** zoom))) * 180) / Math.PI;
  const longitude = (360 * (col + 0.5)) / 2 ** zoom - 180;
  const pitch = Math.max(0, Math.min(1, (Math.abs(latitude) - 29) / 18));
  const steep = Math.max(
    0,
    Math.min(
      1,
      (latitude - 38) / 7,
      (61 - latitude) / 10,
      (longitude + 14) / 12,
      (40 - longitude) / 17,
    ),
  );
  return { pitch: 0.12 + 0.75 * pitch, steep: 0.02 + 0.83 * steep };
}

export function roofProfile(site: Footprint, region: ReturnType<typeof roofContext>): Plan {
  const { flat, holes, base, height: h, x, z, seed } = site;
  const plain = { eave: h, deck: h, inset: 0, ridge: -1 };
  if (base > 0 || holes.length || flat.length < 8) return plain;
  if (h > 16 && h <= 30) {
    if (seed >= region.steep) return plain;
    const roof = cornice(flat, h);
    if (roof) return roof;
  }
  if (flat.length > 20) return plain;
  let radius = Infinity,
    short = Infinity,
    long = 0,
    first = 0;
  let rectangular = flat.length === 8;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length,
      k = (i + 4) % flat.length;
    const ux = flat[j]! - flat[i]!,
      uz = flat[j + 1]! - flat[i + 1]!;
    const vx = flat[k]! - flat[j]!,
      vz = flat[k + 1]! - flat[j + 1]!;
    if (ux * vz <= uz * vx) return plain;
    const d = Math.hypot(ux, uz);
    radius = Math.min(radius, ((flat[i]! - x) * uz - (flat[i + 1]! - z) * ux) / d);
    rectangular &&= Math.abs(ux * vx + uz * vz) < 0.15 * d * Math.hypot(vx, vz);
    if (d < short) {
      short = d;
      first = i / 2;
    }
    long = Math.max(long, d);
  }
  if (radius < 2.6) return plain;
  if (h >= 32 && radius > 6 && seed > 0.17)
    return { eave: h, deck: h - 0.62, inset: 0.35 / radius, ridge: -1 };
  if (h > 30 || radius > 15 || long > 60 || seed >= region.pitch) return plain;
  const rise = Math.min(h * 0.27, 3.8, radius * (0.4 + seed * 0.28));
  if (rectangular && h <= 16 && long / short < 4)
    return { eave: h - rise, deck: h, inset: Math.min(0.93, (0.82 * short) / long), ridge: first };
  if (h >= 11 && radius > 4 && long > 8)
    return { eave: h - rise, deck: h, inset: Math.min(0.52, (0.72 * rise) / radius), ridge: -1 };
  return plain;
}
