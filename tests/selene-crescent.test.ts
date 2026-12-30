import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three/webgpu';
import { afterAll, describe, expect, it } from 'vitest';
import { Yard, pt } from '@/plugins/builtin/selene/ship-fabrication';
import { rails } from '@/plugins/builtin/selene/ship-crescent-rails';
import { framework } from '@/plugins/builtin/selene/ship-crescent-frame';
import { curtain, suiteAtlas } from '@/plugins/builtin/selene/ship-crescent-glass';
import { length, point, sidePoint } from '@/plugins/builtin/selene/ship-crescent';
import { orbit } from '@/plugins/builtin/selene/ship-drum';

describe('Selene rotating pressure sectors', () => {
  const frame = new Yard(),
    panes = new Yard(),
    finish = new MeshBasicMaterial();
  rails(frame);
  framework(frame);
  curtain(frame, panes);
  function solids(y: Yard) {
    return [y.alloy, y.oxide, y.enamel, y.shield, y.blanket]
      .filter((v) => v.i.length > 0)
      .map((v) => {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(v.p, 3));
        geometry.setIndex(v.i);
        return new Mesh(geometry, finish);
      });
  }
  const arch = solids(frame),
    glazing = solids(panes);
  afterAll(() => {
    for (const m of [...arch, ...glazing]) m.geometry.dispose();
    finish.dispose();
  });
  function range(parts: Mesh[], origin: Vector3, direction: Vector3) {
    return new Raycaster(origin, direction).intersectObjects(parts, false)[0]?.distance ?? Infinity;
  }
  function crown(s: number, z: number) {
    const normal = pt(Math.cos(s / orbit), Math.sin(s / orbit), 0);
    const eye = normal.clone().multiplyScalar(7900).setZ(z);
    return 7900 - range(arch, eye, normal.negate());
  }
  it('runs unbroken through a hundred degrees with a clear separation at each end', () => {
    for (const side of [-1, 1]) {
      let last = Infinity;
      for (let i = 0; i <= 20; i++) {
        const radius = crown(side * 262 * i, 477);
        expect(radius).toBeGreaterThan(orbit + 400);
        expect(radius).toBeLessThan(last + 1);
        last = radius;
      }
      expect(crown(0, 477) - last).toBeGreaterThan(305);
      for (const z of [-420, 0, 420])
        expect(crown(side * ((Math.PI * orbit) / 3 - 155), z)).toBe(-Infinity);
    }
  });
  it('sets the utility spine back between both rolled shoulders', () => {
    for (const s of [-4030, -2080, 0, 2260, 4110]) {
      const service = crown(s, 0);
      expect(service).toBeGreaterThan(orbit + 240);
      for (const z of [-477, 477]) expect(crown(s, z) - service).toBeGreaterThan(10);
    }
  });
  it('closes the curved skin at both tips across the full height of the windows', () => {
    for (const s of [-length, length]) {
      const toward = pt(Math.sin(s / orbit), -Math.cos(s / orbit), 0).multiplyScalar(Math.sign(s));
      for (const side of [-1, 1]) {
        for (const h of [-735, -510, -301, -59, 0, 121, 378, 665, 751]) {
          const eye = sidePoint(s, h, side, -6).addScaledVector(toward, -220);
          expect(range(arch, eye, toward)).toBeLessThan(220);
        }
      }
    }
  });
  it('turns each rolled flange without folding its triangles back through the skin', () => {
    let low = 1;
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3(),
      normal = new Vector3();
    for (const strip of [frame.shield, frame.enamel]) {
      for (let i = 0; i < strip.i.length; i += 3) {
        const vertex = strip.i[i]! * 3;
        a.fromArray(strip.p, vertex);
        b.fromArray(strip.p, strip.i[i + 1]! * 3).sub(a);
        c.fromArray(strip.p, strip.i[i + 2]! * 3).sub(a);
        normal.fromArray(strip.n, vertex);
        low = Math.min(low, b.cross(c).normalize().dot(normal));
      }
    }
    expect(low).toBeGreaterThan(0.5);
  });
  it('maintains a habitable floor pitch through both tapered tips', () => {
    const { p, uv } = panes.blanket;
    const angle = (i: number) => Math.atan2(p[i * 3 + 1]!, p[i * 3]!);
    const radius = (i: number) => Math.hypot(p[i * 3]!, p[i * 3 + 1]!);
    const heights: number[] = [],
      widths: number[] = [];
    for (let i = 0; i < p.length / 3; i += 2) {
      heights.push((radius(i) - radius(i + 1)) / (uv[i * 2 + 3]! - uv[i * 2 + 1]!));
      if (i && angle(i) > angle(i - 2)) {
        const span = (angle(i) - angle(i - 2)) * (radius(i) + radius(i - 2)) * 0.5;
        widths.push(span / (uv[i * 2]! - uv[i * 2 - 4]!));
      }
    }
    expect(Math.min(...heights)).toBeCloseTo(3.8, 4);
    expect(Math.max(...heights)).toBeCloseTo(3.8, 4);
    expect(heights.length - widths.length).toBe(2 * 6);
    expect(Math.min(...widths)).toBeGreaterThan(6.8);
    expect(Math.max(...widths)).toBeLessThan(7.6);
  });
  it('retains quiet and occupied neighbourhoods when sixteen suites fit across one pixel', () => {
    const atlas = suiteAtlas();
    const samples: number[] = [];
    for (let y = 0; y < 256; y += 16)
      for (let x = 0; x < 1024; x += 16) {
        let luma = 0;
        for (let v = y; v < y + 16; v++)
          for (let u = x; u < x + 16; u++) {
            const k = 4 * (v * 1024 + u);
            luma += 0.2126 * atlas[k]! + 0.7152 * atlas[k + 1]! + 0.0722 * atlas[k + 2]!;
          }
        samples.push(luma / (255 * 16 * 16));
      }
    samples.sort((a, b) => a - b);
    const quiet = samples[Math.floor(0.1 * samples.length)]!;
    const lively = samples[Math.floor(0.9 * samples.length)]!;
    expect(quiet).toBeGreaterThan(0.005);
    expect(lively).toBeGreaterThan(quiet * 2);
    expect(lively).toBeLessThan(0.23);
  });
  it('recesses the glazing behind the load paths and leaves open lines of sight either side', () => {
    for (const side of [-1, 1]) {
      const forward = pt(0, 0, -side);
      const pier = point(-3211, 141, side * 1600);
      const depth = range(glazing, pier, forward) - range(arch, pier, forward);
      expect(depth).toBeGreaterThan(100);
      expect(depth).toBeLessThan(190);
      for (const s of [-3211, 1756, 3792]) {
        const eye = point(s, 424, side * 1600);
        const pane = range(glazing, eye, forward);
        expect(pane).toBeLessThan(1100);
        expect(range(arch, eye, forward)).toBeGreaterThan(pane);
      }
    }
  });
});
