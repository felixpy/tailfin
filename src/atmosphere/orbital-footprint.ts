import { Quaternion, Vector3, type Matrix3, type PerspectiveCamera } from 'three/webgpu';
import { TILE_PX } from '@/world/world-constants';
import { RADIUS_KM as radius } from './orbital-field';
import {
  MAX_FOOTPRINT,
  NIGHT_ZOOM,
  LEVELS,
  MIN_ZOOM as first,
  MAX_ZOOM as last,
  SLOT_SIDE as slots,
  PAGE_COUNT,
  pageIndex,
  pageKey,
  type OrbitalTile,
} from './orbital-pages';

type Candidate = OrbitalTile & { score: number };

const turn = 2 * Math.PI;
const limit = PAGE_COUNT - 8;

function prioritize(candidates: Map<number, Candidate>) {
  const ordered = [...candidates.values()].toSorted((a, b) => b.score - a.score || a.z - b.z);
  const taken = new Uint8Array(LEVELS * slots * slots);
  const tiles: OrbitalTile[] = [];
  for (const tile of ordered) {
    const slot = pageIndex(tile);
    if (taken[slot]) continue;
    taken[slot] = 1;
    const { z, x, y } = tile;
    tiles.push(tile.night ? { z, x, y, night: true } : { z, x, y });
    if (tiles.length === limit) break;
  }
  return tiles;
}

export function orbitalFootprint(
  camera: PerspectiveCamera,
  observer: Vector3,
  frame: Matrix3,
  sun: Vector3,
  heightPx: number,
): OrbitalTile[] {
  const c = observer.lengthSq() - radius * radius;
  if (!(c > 0 && heightPx > 0)) return [];
  const pose = camera.getWorldQuaternion(new Quaternion());
  const p = camera.projectionMatrix.elements;
  const pixel = 2 / (heightPx * p[5]);
  const candidates = new Map<number, Candidate>();
  const ray = new Vector3();
  const normal = new Vector3();
  const right = new Vector3(1, 0, 0).applyQuaternion(pose).applyMatrix3(frame);
  const up = new Vector3(0, 1, 0).applyQuaternion(pose).applyMatrix3(frame);
  const tangent = new Vector3();
  const rows = 16;
  const columns = Math.max(8, Math.min(40, Math.round((rows * p[5]) / p[0])));
  for (let j = -rows; j <= rows; ++j) {
    const v = j / rows;
    for (let i = -columns; i <= columns; ++i) {
      const u = i / columns;
      ray.set((u + p[8]) / p[0], (v + p[9]) / p[5], -1);
      const angularPitch = pixel / ray.length();
      ray.applyQuaternion(pose).applyMatrix3(frame).normalize();
      const forward = -observer.dot(ray);
      const disc = forward * forward - c;
      if (forward <= 0 || disc <= 0) continue;
      const chord = Math.sqrt(disc);
      const distance = c / (forward + chord);
      normal
        .copy(observer)
        .addScaledVector(ray, distance)
        .multiplyScalar(1 / radius);
      const daylight = normal.dot(sun);
      const night = daylight < 0;
      const t = 0.5 - Math.atanh(normal.y) / turn;
      if (!(t > 0 && t < 1)) continue;
      const s = 0.5 + Math.atan2(normal.x, normal.z) / turn;
      const incidence = chord / radius;
      const dx = tangent
        .copy(right)
        .addScaledVector(ray, normal.dot(right) / incidence)
        .length();
      const dy = tangent
        .copy(up)
        .addScaledVector(ray, normal.dot(up) / incidence)
        .length();
      const footprint =
        angularPitch * distance * Math.max(Math.min(dx, dy), 0.25 * Math.max(dx, dy));
      const scale = (turn * radius * Math.hypot(normal.x, normal.z)) / TILE_PX;
      if (footprint * (1 << first) >= MAX_FOOTPRINT * scale) continue;
      const lod = Math.max(
        first,
        Math.min(night ? NIGHT_ZOOM : last, Math.log2(scale / footprint)),
      );
      const weight = Math.min(1, Math.abs(daylight) * 16, incidence * 5) / (1 + u * u + v * v);
      for (let z = first; z <= Math.ceil(lod); ++z) {
        const side = 1 << z;
        const x = Math.floor(s * side) % side;
        const y = Math.floor(t * side);
        const key = pageKey({ z, x, y, night });
        const score = weight * (z === first ? 2 : Math.min(1, lod + 1 - z));
        const tile = candidates.get(key);
        if (tile) tile.score += score;
        else candidates.set(key, { x, y, z, score, night });
      }
    }
  }
  return prioritize(candidates);
}
