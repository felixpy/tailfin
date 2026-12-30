import { DisposableBag } from '@engine/core/disposable';
import { loadCompressedGLB, type LoadedGLB } from '@engine/three/asset-loader';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import * as THREE from 'three/webgpu';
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
  vi.unstubAllGlobals();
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

function paintCanvas() {
  const canvas = { width: 3072, height: 808, getContext: () => pen };
  const pen: object = new Proxy({}, { get: (_, key) => (key === 'canvas' ? canvas : () => pen) });
  return canvas;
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

  it('loads the widebody directly and switches its cabin and wet exterior without creating Cirrus resources', async () => {
    const id = 'a350-1000';
    const bag = new DisposableBag();
    vi.stubGlobal('document', { createElement: paintCanvas });
    const carrier = bag.track(new THREE.CanvasTexture(document.createElement('canvas')));
    vi.mocked(instrumentCarrier).mockReturnValueOnce(carrier);
    const env = environment();
    const glb = model(id);
    const body = glb.getNode('Airframe')!;
    const deck = glb.getNode('FlightDeck')!;
    const skin = mesh('Skin');
    const fuselage = new THREE.Group().add(skin);
    fuselage.name = 'Fuselage';
    const glass = mesh('Glass');
    const original = glass.geometry;
    const glow = bag.track(new THREE.Texture());
    glass.material.emissiveMap = glow;
    glass.material.emissive.set(0xffb568);
    const bezel = mesh('Alloy');
    const originalBezel = bezel.geometry;
    const ports = new THREE.Group().add(glass, bezel, mesh('Beacon'));
    ports.name = 'Doors_windows_and_ports';
    const nacelle = mesh('Nacelle');
    body.add(fuselage, ports, mesh('Wing'), nacelle);
    const plate = mesh('Plate');
    deck.add(mesh('Panes'), mesh('Readout'), mesh('Lamps'), plate);
    const progress = vi.fn<(ratio: number) => void>();
    vi.mocked(loadCompressedGLB).mockImplementationOnce(async (_url, _resources, report) => {
      report?.(0.65);
      return glb;
    });
    const displays = {
      update: vi.fn<ReturnType<typeof createAirbusDisplays>['update']>(),
      screen: new THREE.CanvasTexture({} as HTMLCanvasElement),
      readout: new THREE.CanvasTexture({} as HTMLCanvasElement),
    };
    vi.mocked(createAirbusDisplays).mockReturnValue(displays);
    const cirrus = vi.spyOn(AIRCRAFT_MODULES.sr22t, 'load');
    const { frame } = await loadAirframe(id, bag, env, progress);
    expect(progress).toHaveBeenCalledExactlyOnceWith(0.65);
    expect(vi.mocked(loadCompressedGLB).mock.calls[0]?.[0]).toBe(
      ASSET_BASE + '/' + FLEET[id].assets.model,
    );
    expect(cirrus).not.toHaveBeenCalled();
    expect(loadWebPTexture).not.toHaveBeenCalled();
    expect(createG1000Avionics).not.toHaveBeenCalled();
    expect(instrumentCarrier).toHaveBeenCalledExactlyOnceWith(bag, FLEET[id].model, FLEET[id].tag);
    expect(plate.material.map).toBe(carrier);
    expect(glass.geometry).toBe(original);
    expect(glass.material.emissiveMap).toBe(glow);
    expect(glass.material.emissive.getHex()).toBe(0xffb568);
    expect(glass.material.side).toBe(THREE.DoubleSide);
    expect(bezel.geometry).toBe(originalBezel);
    expect(skin.material.bumpMap).toBeInstanceOf(THREE.CanvasTexture);
    expect(frame.root.parent).toBeNull();
    expect(frame.exterior).toBe(body);
    expect(frame.action?.id).toBe('primary');
    expect(fuselage.visible).toBe(true);
    expect(ports.visible).toBe(true);
    const telemetry = {} as FlightTelemetry;
    frame.update?.(telemetry, 0, 1, 0, 0);
    const dryRoughness = skin.material.roughness;
    const dryNacelle = nacelle.material.roughness;
    frame.update?.(telemetry, 0, 1, 1, 0);
    expect(body.visible).toBe(true);
    expect(deck.visible).toBe(false);
    expect(skin.material.roughness).toBeLessThan(dryRoughness);
    expect(skin.material.roughness).toBeGreaterThan(0.02);
    expect(nacelle.material.roughness).toBeLessThan(dryNacelle);
    expect(displays.update).not.toHaveBeenCalled();
    env.params.cameraMode = 'cockpit';
    frame.update?.(telemetry, 0, 2, 0, 0);
    expect(body.visible).toBe(false);
    expect(deck.visible).toBe(true);
    expect(displays.update).toHaveBeenCalledExactlyOnceWith(telemetry, 2, env.params.autopilot);
    bag.dispose();
  });

  it.for([false, true])(
    'keeps ambient A350 windows responsive at night with canvas support set to %s',
    async (canvas, { onTestFinished }) => {
      if (canvas) vi.stubGlobal('document', { createElement: paintCanvas });
      const bag = new DisposableBag();
      onTestFinished(() => bag.dispose());
      const env = environment();
      const glb = model('a350-1000');
      const glass = mesh('Glass');
      const source = glass.geometry.setFromPoints([new THREE.Vector3(2.9, 0.373, -17)]);
      glb
        .getNode('Airframe')!
        .add(glass, mesh('Skin'), mesh('Wing'), mesh('Nacelle'), mesh('Beacon'));
      vi.mocked(loadCompressedGLB).mockResolvedValueOnce(glb);
      const { frame } = await loadAirframe('a350-1000', bag, { ...env, exteriorOnly: true });
      expect(createAirbusDisplays).not.toHaveBeenCalled();
      expect(glass.material.emissive.getHex()).toBeGreaterThan(0);
      expect(glass.material.emissiveMap instanceof THREE.CanvasTexture).toBe(canvas);
      expect(glass.geometry.hasAttribute('uv')).toBe(canvas);
      expect(source.hasAttribute('uv')).toBe(false);
      env.params.sunElevation = 25;
      frame.update?.({} as FlightTelemetry, 0, 0, 0, 0);
      const day = glass.material.emissiveIntensity;
      env.params.sunElevation = -15;
      frame.update?.({} as FlightTelemetry, 0, 0, 0, 0);
      expect(glass.material.emissiveIntensity).toBeGreaterThan(day);
    },
  );

  it('keeps ambient Cirrus views free of panels, cockpit textures and map subscriptions', async () => {
    const bag = new DisposableBag();
    const glb = model('sr22t');
    const env = environment();
    env.params.cameraMode = 'cockpit';
    vi.mocked(loadCompressedGLB).mockResolvedValueOnce(glb);
    vi.mocked(loadWebPTexture).mockImplementation(async () => bag.track(new THREE.Texture()));
    const { frame } = await loadAirframe('sr22t', bag, { ...env, exteriorOnly: true });
    frame.activate?.();
    frame.update?.({} as FlightTelemetry, 1 / 60, 1, 0, 0);
    expect(createG1000Avionics).not.toHaveBeenCalled();
    expect(loadWebPTexture).toHaveBeenCalledTimes(4);
    expect(env.getSatelliteMapSource).not.toHaveBeenCalled();
    expect(frame.root.getObjectByName('OverheadMapLight')).toBeUndefined();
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
