import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  Group,
  PerspectiveCamera,
  Mesh,
  MeshStandardMaterial,
  Scene,
  Texture,
  PointLight,
  Vector3,
  RenderTarget,
  type WebGPURenderer,
} from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import { cockpitRooms, createCockpitWarmup } from '@/aircraft/cockpit-warmup';
import { createCockpitLights } from '@/aircraft/cockpit-lights';
import { createAirframeCache } from '@/aircraft/airframe-cache';

function aircraft(plugin = false) {
  const root = new Group(),
    exterior = new Group(),
    deck = new Group(),
    eye = new Group();
  deck.name = plugin ? 'Bridge' : 'FlightDeck';
  root.add(exterior, eye);
  (plugin ? eye : root).add(deck);
  deck.visible = false;
  const frame = { root, exterior, ...(plugin && { eye }) };
  return { frame, root, deck, eye, exterior };
}

function setup(plugin = false) {
  const scene = new Scene(),
    camera = new PerspectiveCamera(),
    scope = new DisposableBag();
  const renderer = {
    compileAsync: vi.fn<WebGPURenderer['compileAsync']>().mockResolvedValue(undefined),
    initTexture: vi.fn<WebGPURenderer['initTexture']>(),
    getRenderTarget: vi.fn<WebGPURenderer['getRenderTarget']>().mockReturnValue(null),
  };
  const { frame, root, deck, exterior, eye } = aircraft(plugin);
  scene.add(root);
  const warm = createCockpitWarmup(renderer, scope);
  const release = vi.fn<() => void>(),
    retain = vi.fn<() => () => void>(() => release);
  warm.bind(frame, cockpitRooms(frame), 65, retain);
  return {
    scene,
    camera,
    frame,
    root,
    deck,
    exterior,
    eye,
    scope,
    renderer,
    warm,
    retain,
    release,
    present: () => warm.afterPresent(scene, camera),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('requestIdleCallback', (run: () => void) => setTimeout(run, 5));
  vi.stubGlobal('cancelIdleCallback', clearTimeout);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('cockpit preparation', () => {
  it.each([true, false])(
    'queues just the hidden cabin of a presented aircraft (plugin %s)',
    async (plugin) => {
      const {
        root,
        deck,
        scene,
        camera,
        frame,
        exterior,
        renderer,
        present,
        warm,
        retain,
        release,
        scope,
      } = setup(plugin);
      const panel = new Mesh(),
        nested = new Group(),
        hidden = new Mesh(),
        body = new Mesh();
      hidden.visible = false;
      nested.add(panel, hidden);
      deck.add(nested, new PointLight());
      exterior.add(body);
      const children = [...root.children];
      await vi.runAllTimersAsync();
      expect(renderer.compileAsync).not.toHaveBeenCalled();
      present();
      present();
      expect(renderer.compileAsync).not.toHaveBeenCalled();
      await vi.runAllTimersAsync();
      expect(renderer.compileAsync).toHaveBeenCalledOnce();
      const [batch, frustum, target] = renderer.compileAsync.mock.calls[0]!;
      expect(batch.children).toEqual([panel]);
      expect(batch.matrixWorldAutoUpdate).toBe(false);
      expect(target).toBe(scene);
      expect(frustum).not.toBe(camera);
      expect(camera.position).toEqual(new Vector3());
      expect(panel.parent).toBe(nested);
      expect(root.children).toEqual(children);
      expect(deck.visible).toBe(false);
      expect(hidden.visible).toBe(false);
      expect(release).toHaveBeenCalledOnce();
      warm.bind(frame, cockpitRooms(frame), 65, retain);
      present();
      await vi.runAllTimersAsync();
      expect(renderer.compileAsync).toHaveBeenCalledOnce();
      scope.dispose();
    },
  );

  it('separates large uploads and only spends idle time on an active, unrendered deck', async () => {
    const { renderer, deck, scope, present } = setup();
    const map = new Texture(),
      other = new Texture();
    map.image = { width: 2048, height: 1024 };
    other.image = { width: 1024, height: 512 };
    const mat = new MeshStandardMaterial({ map, emissiveMap: map, normalMap: other });
    deck.add(new Mesh(undefined, mat), new Mesh(undefined, mat));
    present();
    await vi.runAllTimersAsync();
    expect(renderer.initTexture).toHaveBeenCalledOnce();
    expect(renderer.compileAsync).not.toHaveBeenCalled();
    present();
    await vi.runAllTimersAsync();
    expect(renderer.initTexture).toHaveBeenCalledTimes(2);
    expect(renderer.compileAsync).not.toHaveBeenCalled();
    present();
    await vi.runAllTimersAsync();
    expect(renderer.compileAsync).toHaveBeenCalledOnce();
    scope.dispose();
  });

  it('can be paused, superseded or disposed without submitting stale work', async () => {
    const { renderer, deck, scope, warm, present, retain } = setup();
    deck.add(new Mesh());
    present();
    warm.pause();
    await vi.runAllTimersAsync();
    present();
    const next = aircraft();
    next.deck.add(new Mesh());
    warm.bind(next.frame, [next.deck], 56, retain);
    await vi.runAllTimersAsync();
    renderer.getRenderTarget.mockReturnValueOnce(new RenderTarget());
    present();
    await vi.runAllTimersAsync();
    present();
    scope.dispose();
    await vi.runAllTimersAsync();
    expect(renderer.compileAsync).not.toHaveBeenCalled();
    expect(retain).not.toHaveBeenCalled();
  });

  it('defers hidden tabs and cancels an idle callback on a cockpit cut', async () => {
    const { renderer, deck, present, scope } = setup();
    deck.add(new Mesh());
    vi.stubGlobal('document', { hidden: true });
    present();
    await vi.runAllTimersAsync();
    vi.stubGlobal('document', { hidden: false });
    present();
    deck.visible = true;
    present();
    deck.visible = false;
    present();
    await vi.runAllTimersAsync();
    expect(renderer.compileAsync).not.toHaveBeenCalled();
    scope.dispose();
  });

  it('serializes compiles, pins the submitted frame until completion and discards its tail', async () => {
    const { renderer, deck, frame, warm, present, scope } = setup();
    for (let j = 0; j < 31; j++) deck.add(new Mesh());
    const next = aircraft();
    next.deck.add(new Mesh());
    const disposed = vi.fn<(id: string) => void>();
    const cache = createAirframeCache(
      scope,
      async (id: string, bag) => {
        bag.add(() => disposed(id));
        return id === 'a' ? frame : next.frame;
      },
      1,
    );
    const a = cache.acquire('a');
    await a.ready;
    let finish!: () => void;
    renderer.compileAsync.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    warm.bind(frame, [deck], 80, () => cache.acquire('a').release);
    present();
    await vi.runAllTimersAsync();
    const b = cache.acquire('b');
    await b.ready;
    warm.bind(next.frame, [next.deck], 74, () => cache.acquire('b').release);
    a.release();
    present();
    await vi.runAllTimersAsync();
    expect(renderer.compileAsync).toHaveBeenCalledOnce();
    expect(renderer.compileAsync.mock.calls[0]![0].children.length).toBeLessThan(31);
    expect(disposed).not.toHaveBeenCalled();
    finish();
    await vi.runAllTimersAsync();
    expect(disposed).toHaveBeenCalledExactlyOnceWith('a');
    present();
    await vi.runAllTimersAsync();
    expect(renderer.compileAsync).toHaveBeenCalledTimes(2);
    expect(renderer.compileAsync.mock.calls[1]![0].children).toEqual(next.deck.children);
    b.release();
    scope.dispose();
  });

  it('releases rejected preparations and does not retry a bad batch every frame', async () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    const { deck, renderer, present, release, scope } = setup();
    deck.add(new Mesh());
    renderer.compileAsync.mockRejectedValueOnce(new Error('device lost'));
    present();
    await vi.runAllTimersAsync();
    present();
    await vi.runAllTimersAsync();
    expect(release).toHaveBeenCalledOnce();
    expect(renderer.compileAsync).toHaveBeenCalledOnce();
    scope.dispose();
  });
});

describe('light membership', () => {
  it('keeps the light IDs across a deck cut, preserves animated values and restores hangar layers', () => {
    const lifetime = new DisposableBag();
    const lights = createCockpitLights(lifetime);
    const { root, frame, deck, exterior } = aircraft();
    const lamp = new PointLight(0x88aaff, 0.75, 2.75, 1.86),
      bay = new PointLight(0xffbb88, 1);
    deck.add(lamp);
    exterior.add(bay);
    root.position.set(1100, 1573, -1375);
    root.rotation.y = 0.64;
    deck.position.set(2, 3, 4);
    lamp.position.set(0.14, 1.9, 0.13);
    function visible() {
      const list: PointLight[] = [];
      root.traverseVisible((node) => {
        if (node instanceof PointLight && node.layers.mask === 1) list.push(node);
      });
      return list;
    }
    lights.bind(frame, cockpitRooms(frame));
    lights.update();
    const original = visible();
    expect(original.length).toBe(1);
    expect(original[0]!.color).toEqual(bay.color);
    exterior.visible = false;
    deck.visible = true;
    lights.update();
    expect(visible()).toEqual(original);
    const active = original[0]!;
    expect(
      active.getWorldPosition(new Vector3()).distanceTo(lamp.getWorldPosition(new Vector3())),
    ).toBeLessThan(1e-8);
    expect(active.color).toEqual(lamp.color);
    expect(active.intensity).toBe(lamp.intensity);
    expect(active.decay).toBe(lamp.decay);
    expect(active.distance).toBe(lamp.distance);
    lamp.intensity = 0.45;
    lights.update();
    expect(active.intensity).toBe(0.45);
    expect(lights.inspect(() => deck.clone().children[0]!.layers.mask)).toBe(1);
    expect(() =>
      lights.inspect(() => {
        throw new Error('preview failed');
      }),
    ).toThrow('preview failed');
    expect(visible()).toEqual(original);
    deck.visible = false;
    lights.update();
    expect(active.intensity).toBe(0);
    const another = aircraft(true);
    const second = new PointLight();
    another.deck.add(second);
    lights.bind(another.frame, cockpitRooms(another.frame));
    expect(active.parent).toBe(another.root);
    expect(lamp.layers.mask).toBe(1);
    expect(bay.layers.mask).toBe(1);
    lifetime.dispose();
    expect(second.layers.mask).toBe(1);
    expect(active.parent).toBeNull();
  });
});
