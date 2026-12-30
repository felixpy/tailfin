import { Ray, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import manifest from '@/plugins/builtin/selene/manifest';
import { freight } from '@/plugins/builtin/selene/ship-freight';
import { cargoGate } from '@/plugins/builtin/selene/ship-cargo-gate';
import { pt, Yard } from '@/plugins/builtin/selene/ship-fabrication';
import { prow } from '@/plugins/builtin/selene/ship-prow';
import { shoulder } from '@/plugins/builtin/selene/ship-fairings';

function hit(y: Yard, origin: Vector3, direction: Vector3, cull = true) {
  const ray = new Ray(origin, direction),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    p = new Vector3();
  let distance = Infinity;
  for (const surface of [y.alloy, y.oxide, y.blanket, y.enamel, y.shield, y.lit, y.foil]) {
    const { i, p: positions } = surface;
    for (let k = 0; k < i.length; k += 3) {
      a.fromArray(positions, 3 * i[k]!);
      b.fromArray(positions, 3 * i[k + 1]!);
      c.fromArray(positions, 3 * i[k + 2]!);
      if (ray.intersectTriangle(a, b, c, cull, p))
        distance = Math.min(distance, origin.distanceTo(p));
    }
  }
  return distance;
}

describe('Selene pressure shell', () => {
  it('seats both tracker footings and the cable runs on one level across the joints', () => {
    const shell = new Yard();
    for (const sign of [-1, 1]) {
      shoulder(shell, sign);
      const x = sign * 925,
        z = sign < 0 ? -10594 : -10376,
        scale = sign < 0 ? 0.39 : 0.29;
      const height = (across: number, along: number) =>
        1300 - hit(shell, pt(across, 1300, along), pt(0, -1, 0));
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6;
        expect(
          height(x + 352 * scale * Math.cos(angle), z + 352 * scale * Math.sin(angle)),
        ).toBeCloseTo(1188, 4);
      }
      for (const mast of [-10130, -9930, -9620, -9470])
        expect(height(x + 65, mast)).toBeCloseTo(1188, 4);
      const crown = [0, 394, 503, 608, 699].map((d) => height(x + sign * d, -10620));
      expect(crown.every(Number.isFinite)).toBe(true);
      expect(crown.toSorted((a, b) => b - a)).toEqual(crown);
    }
  });

  it('narrows both shoulders into the fixed receiver without a break at the expansion ring', () => {
    const shell = new Yard();
    for (const side of [-1, 1]) {
      shoulder(shell, side);
      const width = (z: number) => 3100 - hit(shell, pt(side * 3100, 40, z), pt(-side, 0, 0));
      const course = [-5050, -4630, -4270, -4018, -3650, -2970, -2330].map(width);
      expect(course.every(Number.isFinite)).toBe(true);
      expect(course.toSorted((a, b) => b - a)).toEqual(course);
      expect(course[0]).toBeGreaterThan(1450);
      expect(course.at(-1)).toBeLessThan(1100);
    }
  });

  it('backs the opening and recesses both cargo leaves behind the outside lip', () => {
    const gate = new Yard();
    for (const side of [-1, 1]) {
      cargoGate(gate, side);
      const surface = (height: number, z: number) =>
        3000 - hit(gate, pt(side * 3000, 108 + height * 0.465, -7000 + z * 0.667), pt(-side, 0, 0));
      const seal = surface(0, 0);
      expect(Number.isFinite(seal)).toBe(true);
      for (const z of [-520, 520]) {
        const face = surface(0, z),
          lip = surface(358, z);
        expect(face - seal).toBeGreaterThan(25);
        expect(lip - face).toBeGreaterThan(15);
        expect(lip - face).toBeLessThan(50);
      }
    }
  });

  it('leaves every optical aperture clear both along its axis and from the inspection camera', () => {
    const shell = new Yard();
    prow(shell);
    const eye = pt(...manifest.vehicles.selene.camera.wing.eyeM);
    for (const [x, h, z, r] of [
      [0, 0, -11958, 282],
      [76, 835, -12278, 52],
      [-643, -448, -12054, 52],
      [562, -490, -12000, 92],
    ] as const) {
      for (let j = 0; j < 8; j++) {
        const a = (Math.PI * j) / 4;
        const rim = pt(x + r * Math.cos(a), h + r * Math.sin(a), z);
        expect(hit(shell, rim, pt(0, 0, -1), false)).toBe(Infinity);
        const view = rim.clone().sub(eye);
        expect(hit(shell, eye, view.clone().normalize(), false)).toBeGreaterThan(view.length());
      }
    }
  });

  it('bridges the centreline and retains the lift attachment and clear suspension run', () => {
    const shell = new Yard();
    prow(shell);
    for (const z of [-14600, -14455, -14220]) {
      for (const x of [-278, 0, 278]) {
        const level = 1700 - hit(shell, pt(x, 1700, z), pt(0, -1, 0));
        expect(level).toBeGreaterThan(540);
        expect(level).toBeLessThan(739);
      }
    }
    let tip = Infinity;
    for (let i = 2; i < shell.alloy.p.length; i += 3) tip = Math.min(tip, shell.alloy.p[i]!);
    expect(tip).toBe(-15017.5);
    const up = pt(0, 1, 0);
    expect(hit(shell, pt(0, -935, -8360), pt(0, 0, 1))).toBeCloseTo(180, 5);
    for (const x of [-45, 0, 45]) {
      expect(hit(shell, pt(x, -1015, -8360), up)).toBeCloseTo(115, 4);
      expect(hit(shell, pt(x, -1015, -8360), up.clone().negate(), false)).toBe(Infinity);
    }
  });

  it('keeps the outboard cargo fittings below the ceramic fairings on both sides', () => {
    const hull = new Yard(),
      tanks = new Yard();
    freight(tanks);
    const points = new Map<string, Vector3>();
    for (const sheet of [tanks.alloy, tanks.oxide, tanks.blanket, tanks.enamel]) {
      for (let i = 0; i < sheet.p.length; i += 3) {
        const p = new Vector3().fromArray(sheet.p, i);
        if (Math.abs(p.x) < 770 || p.y < -1390) continue;
        const bucket = Math.round(p.x / 50) + '/' + Math.round(p.z / 120);
        if ((points.get(bucket)?.y ?? -Infinity) < p.y) points.set(bucket, p);
      }
    }
    for (const side of [-1, 1]) shoulder(hull, side);
    expect(points.size).toBeGreaterThan(15);
    for (const p of points.values()) {
      const underside = -2600 + hit(hull, pt(p.x, -2600, p.z), pt(0, 1, 0));
      expect(Number.isFinite(underside)).toBe(true);
      expect(underside - p.y).toBeGreaterThan(50);
    }
  });
});
