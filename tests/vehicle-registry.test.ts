import { DisposableBag } from '@engine/core/disposable';
import { loadCompressedGLB, type LoadedGLB } from '@engine/three/asset-loader';
import { afterEach, describe, expect, expectTypeOf, it, onTestFinished, vi } from 'vitest';
import * as THREE from 'three/webgpu';
import { A350_LIVERY_ART } from '@/aircraft/models/a350/paint';
import { AIRCRAFT_MODULES, loadAirframe } from '@/aircraft/registry';
import type { AssemblyContext } from '@/aircraft/runtime';
import { loadWebPTexture } from '@/aircraft/texture-loader';
import { createAirbusDisplays } from '@/avionics/widebody-displays';
import { createG1000Avionics, type FlightDeckAvionics } from '@/avionics/g1000-system';
import { instrumentCarrier } from '@/avionics/deck-panels';
import { ASSET_BASE, DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { FLEET } from '@/config/fleet.catalog';
import type { AircraftId, FlightTelemetry } from '@/contracts';

vi.mock('@engine/three/asset-loader', () => ({
  loadCompressedGLB: vi.fn<typeof loadCompressedGLB>(),
}));
vi.mock('@/aircraft/texture-loader', () => ({
  loadWebPTexture: vi.fn<typeof loadWebPTexture>(),
}));
vi.mock('@/avionics/widebody-displays', () => ({
  createAirbusDisplays: vi.fn<typeof createAirbusDisplays>(),
}));
vi.mock('@/avionics/g1000-system', () => ({
  createG1000Avionics: vi.fn<typeof createG1000Avionics>(),
}));
vi.mock('@/avionics/deck-panels', () => ({ instrumentCarrier: vi.fn<typeof instrumentCarrier>() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function environment() {
  return {
    params: { ...DEFAULT_FLIGHT_SETTINGS },
    sampleElevation: () => 0,
    sampleCloudDensity: () => 0,
    getSatelliteMapSource: vi.fn<() => null>(() => null),
  };
}

function model(id: AircraftId) {
  const scene = new THREE.Group();
  const byName = new Map<string, THREE.Object3D>();
  for (const name of FLEET[id].assets.requiredNodes) {
    const node = new THREE.Group();
    node.name = name;
    scene.add(node);
    byName.set(name, node);
  }
  return {
    scene,
    byName,
    getNode: (name: string) => byName.get(name),
    animations: [],
    gltf: {} as LoadedGLB['gltf'],
  };
}

function mesh(name: string) {
  const material = new THREE.MeshStandardMaterial({ name });
  return new THREE.Mesh(new THREE.BufferGeometry(), material);
}

describe('aircraft runtime registry', () => {
  it('accepts variants with shared assets and rejects incompatible airframes', () => {
    const variant = {
      ...FLEET.sr22t,
      model: 'Variant',
      motion: { ...FLEET.sr22t.motion, cruiseKt: 225 },
      camera: { ...FLEET.sr22t.camera, cockpit: null, wing: null },
    };
    type Card = AssemblyContext<'sr22t'>['card'];
    expectTypeOf(variant).toExtend<Card>();
    expectTypeOf(FLEET['a350-1000']).not.toExtend<Card>();
  });

  it('loads a typed aircraft module for every catalog entry and rejects inherited keys', async () => {
    expect(Object.keys(AIRCRAFT_MODULES).toSorted()).toEqual(Object.keys(FLEET).toSorted());
    for (const definition of Object.values(AIRCRAFT_MODULES)) {
      const module = await definition.load();
      expect(module.assemble).toBeTypeOf('function');
      expect(definition.bindControls).toBeTypeOf('function');
    }
    await expect(
      loadAirframe('constructor' as AircraftId, new DisposableBag(), environment()),
    ).rejects.toThrow('Unknown aircraft');
    expect(loadCompressedGLB).not.toHaveBeenCalled();
  });

  it('rejects a missing scene node before creating any panel or attaching controls', async () => {
    const id = 'a350-1000';
    const glb = model(id);
    glb.byName.delete('Airframe');
    vi.mocked(loadCompressedGLB).mockResolvedValueOnce(glb);
    await expect(loadAirframe(id, new DisposableBag(), environment())).rejects.toThrow(
      'missing Airframe',
    );
    expect(createAirbusDisplays).not.toHaveBeenCalled();
  });

  it('rejects a flight menu action that the assembled aircraft cannot perform', async () => {
    const bag = new DisposableBag();
    const root = new THREE.Group();
    vi.spyOn(AIRCRAFT_MODULES['c-17'], 'load').mockResolvedValueOnce({
      assemble: async () => ({ root, exterior: root, rig: { surfaces: new Map() } }),
    });
    await expect(loadAirframe('c-17', bag, environment())).rejects.toThrow('action does not match');
    bag.dispose();
  });

  it('does not start loading assets after teardown and suppresses progress from late decodes', async () => {
    const bag = new DisposableBag();
    const env = environment();
    const id = 'a350-1000';
    const first = loadAirframe(id, bag, env);
    bag.dispose();
    await expect(first).rejects.toThrow('closed');
    expect(loadCompressedGLB).not.toHaveBeenCalled();
    const progress = vi.fn<(ratio: number) => void>();
    vi.mocked(loadCompressedGLB).mockImplementationOnce(async (_file, resources, report) => {
      resources.dispose();
      report?.(1);
      return model(id);
    });
    await expect(loadAirframe(id, new DisposableBag(), env, progress)).rejects.toThrow('closed');
    expect(progress).not.toHaveBeenCalled();
  });

  it('loads the widebody directly, binds its own clips and switches its wet exterior without creating Cirrus resources', async () => {
    const id = 'a350-1000';
    const bag = new DisposableBag();
    const env = environment();
    const glb = model(id);
    const body = glb.getNode('Airframe')!;
    const deck = glb.getNode('FlightDeck')!;
    const painted = (name: string) => {
      const part = mesh(name);
      part.material.map = new THREE.Texture({ width: 4, height: 4 } as ImageBitmap);
      return part;
    };
    const skin = painted('Skin');
    body.add(mesh('Glass'), mesh('Beacon'), skin, painted('Wing'), painted('Gear'));
    const clips = ['aileron', 'elevator', 'rudder', 'flaps', 'gear', 'fan_spin.1', 'fan_spin.3'];
    const animations = clips.map((name) => new THREE.AnimationClip(name, 1, []));
    const progress = vi.fn<(ratio: number) => void>();
    vi.mocked(loadCompressedGLB).mockImplementationOnce(async (_url, _resources, report) => {
      report?.(0.65);
      return { ...glb, animations };
    });
    const cirrus = vi.spyOn(AIRCRAFT_MODULES.sr22t, 'load');
    const art = vi.fn<typeof fetch>(async () => new Response(new Blob([new Uint8Array(4)])));
    vi.stubGlobal('fetch', art);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4, height: 4 }) as ImageBitmap),
    );
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const { frame } = await loadAirframe(id, bag, env, progress);
    expect(progress).toHaveBeenCalledExactlyOnceWith(0.65);
    expect(vi.mocked(loadCompressedGLB).mock.calls[0]?.[0]).toBe(
      ASSET_BASE + '/' + FLEET[id].assets.model,
    );
    // Every image livery's atlases are fetched up front; the house livery is baked into the model.
    const files = Object.values(A350_LIVERY_ART).flatMap((set) => Object.values(set));
    expect(art).toHaveBeenCalledTimes(files.length);
    for (const name of files)
      expect(
        art.mock.calls.some(([url]) => typeof url === 'string' && url.endsWith('/' + name)),
      ).toBe(true);
    expect(cirrus).not.toHaveBeenCalled();
    expect(loadWebPTexture).not.toHaveBeenCalled();
    expect(createG1000Avionics).not.toHaveBeenCalled();
    expect(createAirbusDisplays).not.toHaveBeenCalled();
    expect(frame.root.parent).toBeNull();
    expect(frame.exterior).toBe(body);
    expect(frame.root.animations.map((clip) => clip.name)).toEqual(clips);
    expect([...frame.rig.surfaces.keys()]).toEqual(['Skin', 'Wing', 'Gear']);
    const telemetry = {} as FlightTelemetry;
    frame.update?.(telemetry, 0, 1, 0, 0);
    const dryRoughness = skin.material.roughness;
    frame.update?.(telemetry, 0, 1, 1, 0);
    expect(body.visible).toBe(true);
    expect(deck.visible).toBe(false);
    expect(skin.material.roughness).toBeLessThan(dryRoughness);
    expect(skin.material.roughness).toBeGreaterThan(0.02);
    // The model has no flight-deck interior, so the cockpit view keeps the airframe.
    env.params.cameraMode = 'cockpit';
    frame.update?.(telemetry, 0, 2, 0, 0);
    expect(body.visible).toBe(true);
    expect(deck.visible).toBe(true);
    bag.dispose();
  });

  it('loads only declared Cirrus textures and owns its avionics, borrowed preview and satellite map', async () => {
    const bag = new DisposableBag();
    const glb = model('sr22t');
    const env = environment();
    const map = { image: {} as HTMLCanvasElement, minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
    const getSatelliteMapSource = vi.fn<() => typeof map>(() => map);
    const blade = mesh('Mat_PropBlade');
    const blur = mesh('Mat_PropBlur');
    glb.scene.add(blade, blur);
    vi.mocked(loadCompressedGLB).mockResolvedValueOnce(glb);
    vi.mocked(loadWebPTexture).mockImplementation(async () => bag.track(new THREE.Texture()));
    const avionics = {
      pfdTexture: new THREE.CanvasTexture({} as HTMLCanvasElement),
      mfdTexture: new THREE.CanvasTexture({} as HTMLCanvasElement),
      instrumentFaces: mesh('InstrumentFaces'),
      dispose: vi.fn<() => void>(),
      update: vi.fn<FlightDeckAvionics['update']>(),
      setSatelliteMapSource: vi.fn<NonNullable<FlightDeckAvionics['setSatelliteMapSource']>>(),
    };
    vi.mocked(createG1000Avionics).mockReturnValue(avionics);
    const { frame } = await loadAirframe('sr22t', bag, { ...env, getSatelliteMapSource });
    expect(
      vi
        .mocked(loadWebPTexture)
        .mock.calls.map(([url]) => url)
        .toSorted(),
    ).toEqual(
      Object.values(FLEET.sr22t.assets.textures)
        .map((name) => ASSET_BASE + '/' + name)
        .toSorted(),
    );
    expect(createAirbusDisplays).not.toHaveBeenCalled();
    expect(avionics.pfdTexture.flipY).toBe(false);
    expect(avionics.mfdTexture.flipY).toBe(false);
    expect(getSatelliteMapSource).not.toHaveBeenCalled();
    frame.activate?.();
    expect(avionics.setSatelliteMapSource).toHaveBeenCalledExactlyOnceWith(map);
    env.params.cameraMode = 'cockpit';
    const telemetry = {} as FlightTelemetry;
    frame.update?.(telemetry, 0.05, 1.1, 0.8, 0.1);
    expect(avionics.update).toHaveBeenCalledExactlyOnceWith(0.05, 1.1, telemetry, true);

    const preview = new DisposableBag();
    const clone = new THREE.Group();
    const stillBlade = blade.clone();
    const stillBlur = blur.clone();
    clone.add(stillBlade, stillBlur);
    frame.preparePreview?.(clone, preview);
    expect(stillBlade.material).not.toBe(blade.material);
    expect(stillBlur.visible).toBe(false);
    expect(blur.visible).toBe(true);
    preview.dispose();
    expect(avionics.dispose).not.toHaveBeenCalled();
    bag.dispose();
    expect(avionics.dispose).toHaveBeenCalledOnce();
  });
});
