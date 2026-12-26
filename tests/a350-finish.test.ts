import { DisposableBag } from '@engine/core/disposable';
import { disposeObject3D } from '@engine/three/dispose';
import * as THREE from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { factoryFinish } from '@/aircraft/finish';
import { bindPaint } from '@/aircraft/flight-livery';
import { airlinerRig } from '@/aircraft/models/a350/paint';
import { FLEET, isAircraft, isLiveryChoice } from '@/config/fleet.catalog';
import { isFixedLivery, type FixedLiveryId } from '@/config/liveries.catalog';

const id = 'a350-1000';
const { model, tag, liveries } = FLEET[id];
const editable = ['midnight', 'glacier', 'meridian', 'bourget'] as const;
const fixed = [
  'airbus',
  'cathay-pacific',
  'delta',
  'lufthansa',
  'qatar-airways',
  'turkish-airlines',
] as const satisfies readonly FixedLiveryId[];

afterEach(() => vi.unstubAllGlobals());

function traceLettering() {
  const labels = new Set<string>();
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const ctx = new Proxy(
    {
      fillText: (text: string) => labels.add(text),
      measureText: () => ({
        width: 100,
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
  it('keeps the original editable schemes and restricts fixed liveries to the A350', () => {
    expect(factoryFinish(id).livery).toBe('midnight');
    expect(new Set(liveries.filter(isFixedLivery))).toEqual(new Set(fixed));
    expect(new Set(liveries.filter((key) => !isFixedLivery(key)))).toEqual(new Set(editable));
    const fleet = Object.keys(FLEET).filter(isAircraft);
    for (const livery of fixed) {
      const available = fleet.filter((key) => isLiveryChoice(key, livery));
      expect(available, livery).toEqual([id]);
    }
  });

  it('removes personal lettering from fixed paint and restores it on editable finishes', () => {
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
    const personal = [marks.airline.text, 'YQ', marks.github.text, '@' + marks.x.text];
    for (const livery of ['midnight', ...fixed, ...editable] as const) {
      labels.clear();
      paint({ ...marks, livery });
      expect(labels.has(tag), livery).toBe(true);
      const custom = personal.filter((text) => labels.has(text));
      expect(custom, livery).toEqual(isFixedLivery(livery) ? [] : personal);
      const brand = isFixedLivery(livery) ? livery.split('-')[0]! : 'yukon';
      expect([...labels].join('').toLowerCase().replaceAll(' ', ''), livery).toContain(brand);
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
