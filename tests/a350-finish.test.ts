import { DisposableBag } from '@engine/core/disposable';
import { disposeObject3D } from '@engine/three/dispose';
import * as THREE from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowsMark, factoryFinish, MARK_LIMITS, MARKS } from '@/aircraft/finish';
import { bindPaint } from '@/aircraft/flight-livery';
import * as markings from '@/aircraft/markings';
import { isBrandedLivery, type BrandedLiveryId } from '@/aircraft/models/a350/fuselage-paint';
import { airlinerRig } from '@/aircraft/models/a350/paint';
import { FLEET, isAircraft, isLiveryChoice } from '@/config/fleet.catalog';
import { LIVERIES } from '@/config/liveries.catalog';

const id = 'a350-1000';
const { model, tag, liveries } = FLEET[id];
const editable = ['midnight', 'glacier', 'meridian', 'bourget'] as const;
const branded = [
  'airbus',
  'cathay-pacific',
  'delta',
  'lufthansa',
  'qatar-airways',
  'turkish-airlines',
] as const satisfies readonly BrandedLiveryId[];

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function traceLettering() {
  const labels: string[] = [];
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const ctx = new Proxy(
    {
      fillText: (text: string) => labels.push(text),
      measureText: (text: string) => ({
        width: text.length * 56,
        actualBoundingBoxLeft: 50,
        actualBoundingBoxRight: 50,
        actualBoundingBoxAscent: 40,
        actualBoundingBoxDescent: 40,
      }),
      createLinearGradient: gradient,
      createRadialGradient: gradient,
    },
    { get: (target, key): unknown => Reflect.get(target, key) ?? noop },
  );
  vi.stubGlobal('Path2D', vi.fn<typeof Path2D>());
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  return labels;
}

describe('A350-1000 finishes', () => {
  it('allows handles on every A350 scheme and reserves branded artwork for the A350', () => {
    expect(factoryFinish(id).livery).toBe('midnight');
    expect(new Set(liveries.filter(isBrandedLivery))).toEqual(new Set(branded));
    expect(new Set(liveries.filter((key) => !isBrandedLivery(key)))).toEqual(new Set(editable));
    for (const key of liveries) {
      const fields = MARKS.filter((field) => allowsMark(LIVERIES[key], field));
      expect(fields, key).toEqual(isBrandedLivery(key) ? ['github', 'x'] : MARKS);
    }
    const fleet = Object.keys(FLEET).filter(isAircraft);
    for (const livery of branded) {
      const available = fleet.filter((key) => isLiveryChoice(key, livery));
      expect(available, livery).toEqual([id]);
    }
  });

  it('paints both handles on each side without replacing the brand or losing personal titles', () => {
    const labels = traceLettering();
    const marks = {
      airline: { text: 'YUKON QUARTZ', visible: true },
      github: { text: 'sky-region', visible: true },
      x: { text: 'sky_watch', visible: true },
    };
    const bag = new DisposableBag();
    const materials = ['Skin', 'Fin'].map((name) =>
      bag.track(new THREE.MeshStandardMaterial({ name })),
    );
    const mesh = new THREE.Mesh(bag.track(new THREE.BufferGeometry()), materials);
    const paint = bindPaint(mesh, airlinerRig(model, tag), bag);
    for (const livery of ['midnight', ...branded, ...editable] as const) {
      labels.length = 0;
      paint({ ...marks, livery });
      for (const label of [tag, marks.github.text, '@' + marks.x.text]) {
        expect(
          labels.filter((text) => text === label),
          livery,
        ).toHaveLength(2);
      }
      const hasBrand = isBrandedLivery(livery);
      expect(labels.includes(marks.airline.text), livery).toBe(!hasBrand);
      expect(labels.includes('YQ'), livery).toBe(!hasBrand);
      const brand = hasBrand ? livery.split('-')[0]! : 'yukon';
      expect(labels.join('').toLowerCase().replaceAll(' ', ''), livery).toContain(brand);
    }
    bag.dispose();
  });

  it('repaints only the fuselage when handles change and ignores a masked title', () => {
    const labels = traceLettering();
    const bag = new DisposableBag();
    const skin = bag.track(new THREE.MeshStandardMaterial({ name: 'Skin' }));
    const fin = bag.track(new THREE.MeshStandardMaterial({ name: 'Fin' }));
    const mesh = new THREE.Mesh(bag.track(new THREE.BufferGeometry()), [skin, fin]);
    const paint = bindPaint(mesh, airlinerRig(model, tag), bag, true);
    const finish = { ...factoryFinish(id), livery: 'delta' } as const;
    paint(finish);
    const [body, tail] = mesh.material;
    const before = [body!.map!.version, tail!.map!.version];
    paint({ ...finish, airline: { text: 'Other name', visible: true } });
    expect([body!.map!.version, tail!.map!.version]).toEqual(before);
    for (const [github, x] of [
      [false, true],
      [true, false],
      [false, false],
    ] as const) {
      labels.length = 0;
      paint({
        ...finish,
        github: { ...finish.github, visible: github },
        x: { ...finish.x, visible: x },
      });
      expect(labels).toContain('DELTA');
      expect(labels.includes(finish.github.text)).toBe(github);
      expect(labels.includes('@' + finish.x.text)).toBe(x);
      expect(tail!.map!.version).toBe(before[1]);
    }
    bag.dispose();
  });

  it('keeps long handles on separate rows within the same fuselage space on both sides', () => {
    const labels = traceLettering();
    const sponsor = vi.spyOn(markings, 'sponsor');
    const bag = new DisposableBag();
    const skin = bag.track(new THREE.MeshStandardMaterial({ name: 'Skin' }));
    const mesh = new THREE.Mesh(bag.track(new THREE.BufferGeometry()), skin);
    const paint = bindPaint(mesh, airlinerRig(model, tag), bag);
    const github = 'W'.repeat(MARK_LIMITS.github);
    const x = 'W'.repeat(MARK_LIMITS.x);
    for (const livery of branded) {
      sponsor.mockClear();
      labels.length = 0;
      paint({
        ...factoryFinish(id),
        livery,
        github: { text: github, visible: true },
        x: { text: x, visible: true },
      });
      expect(labels, livery).toContain(github);
      expect(labels, livery).toContain('@' + x);
      expect(sponsor).toHaveBeenCalledTimes(4);
      for (const side of [0, 2]) {
        const [, , , left, top, width, height] = sponsor.mock.calls[side]!;
        const [, , , right, bottom] = sponsor.mock.calls[side + 1]!;
        expect(left).toBe(right);
        expect(bottom - top).toBeGreaterThan(height);
        const station = side === 0 ? left : 73.79 - left;
        const [start, end] = livery === 'airbus' ? ([24, 41.7] as const) : ([43.1, 52.8] as const);
        expect(station - width / 2).toBeGreaterThan(start);
        expect(station + width / 2).toBeLessThan(end);
      }
    }
    bag.dispose();
  });

  it('releases a flight texture once, even when a pair of engines shares it', () => {
    traceLettering();
    const bag = new DisposableBag();
    const body = new THREE.Group();
    const nacelle = new THREE.MeshStandardMaterial({ name: 'Nacelle' });
    body.add(
      new THREE.Mesh(new THREE.BufferGeometry(), nacelle),
      new THREE.Mesh(new THREE.BufferGeometry(), nacelle),
    );
    bag.add(() => disposeObject3D(body));
    const paint = bindPaint(body, airlinerRig(model, tag), bag);
    paint(factoryFinish(id));
    const releaseMap = vi.spyOn(nacelle.map!, 'dispose');
    bag.dispose();
    expect(releaseMap).toHaveBeenCalledOnce();
  });

  it('shares one preview texture across skin meshes and releases only preview resources', () => {
    traceLettering();
    const bag = new DisposableBag();
    const flightMap = new THREE.Texture();
    const skin = new THREE.MeshStandardMaterial({ name: 'Skin', map: flightMap });
    const original = new THREE.Mesh(new THREE.BufferGeometry(), skin);
    const preview = original.clone();
    const twin = original.clone();
    preview.add(twin);
    const paint = bindPaint(preview, airlinerRig(model, tag), bag, true);
    const material = preview.material;
    expect(material).not.toBe(skin);
    expect(twin.material).toBe(material);
    const releaseSkin = vi.spyOn(skin, 'dispose');
    const releaseMaterial = vi.spyOn(material, 'dispose');
    const map = material.map!;
    expect(map).not.toBe(flightMap);
    const releaseMap = vi.spyOn(map, 'dispose');
    const finish = { ...factoryFinish(id), livery: 'delta' } as const;
    paint(finish);
    const version = map.version;
    paint({ ...finish });
    expect(map.version).toBe(version);
    expect(skin.map).toBe(flightMap);
    bag.dispose();
    bag.dispose();
    expect(releaseMaterial).toHaveBeenCalledOnce();
    expect(releaseMap).toHaveBeenCalledOnce();
    expect(releaseSkin).not.toHaveBeenCalled();
    flightMap.dispose();
    skin.dispose();
    original.geometry.dispose();
  });
});
