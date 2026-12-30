import { createGlobalGeoTransform, createWorldReprojection } from '../geo-math';

export interface RunwaySite {
  readonly ident: string;
  readonly start: { lat: number; lon: number };
  readonly end: { lat: number; lon: number };
  readonly length: number;
  readonly width: number;
  readonly elevation: number;
  readonly thresholdOffset: number;
  readonly asphaltWidth: number;
}

export const zurich: RunwaySite = {
  ident: 'LSZH 14/32',
  start: { lat: 47.483076, lon: 8.534729 },
  end: { lat: 47.461291, lon: 8.564461 },
  length: 3300,
  width: 60,
  elevation: 1402 * 0.3048,
  thresholdOffset: 150,
  asphaltWidth: 22.5,
};

export const grade = { flat: 76, fade: 142, clear: 165 };

export function projectStrip(site: RunwaySite, origin: { lat: number; lon: number }) {
  const to = createGlobalGeoTransform(origin.lat, origin.lon);
  const project = ({ lat, lon }: RunwaySite['start']) =>
    createWorldReprojection(createGlobalGeoTransform(lat, lon), to)(0, 0);
  const a = project(site.start);
  const b = project(site.end);
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  const scale = length / site.length;
  const ux = dx / (length * scale),
    uz = dz / (length * scale);
  const cx = (a.x + b.x) * 0.5,
    cz = (a.z + b.z) * 0.5;
  const half = site.length * 0.5;
  const extent = scale * (half + grade.clear);
  return {
    origin: a,
    cx,
    cz,
    ux,
    uz,
    scale,
    yaw: Math.atan2(-dx, -dz),
    distance(x: number, z: number) {
      const dX = x - cx,
        dZ = z - cz;
      if (Math.abs(dX) > extent || Math.abs(dZ) > extent) return Infinity;
      const along = dX * ux + dZ * uz;
      const across = dZ * ux - dX * uz;
      return Math.max(Math.abs(along) - half, Math.abs(across));
    },
    elevation(x: number, z: number, dem: number) {
      const d = this.distance(x, z);
      if (d >= grade.fade) return dem;
      if (d <= grade.flat) return site.elevation;
      const t = (d - grade.flat) / (grade.fade - grade.flat);
      return site.elevation + (dem - site.elevation) * t * t * (3 - 2 * t);
    },
  };
}
