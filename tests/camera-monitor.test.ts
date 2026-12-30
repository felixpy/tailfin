// @vitest-environment jsdom
import { DisposableBag } from '@engine/core/disposable';
import * as T from 'three/webgpu';
import { vec4 } from 'three/tsl';
import { expect, it, vi, onTestFinished } from 'vitest';
import { createCameraMonitor } from '@/app/camera-monitor';
import type { AtmosphereCloudsHandle } from '@/contracts';
import type { CameraFeed } from '@/plugins/sdk';

function station() {
  const renderer = new T.WebGPURenderer({ canvas: document.createElement('canvas') });
  renderer.setSize(1440, 810, false);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(48, 16 / 9, 0.01, 15000);
  const disposables = new DisposableBag();
  const room = new T.Group(),
    crew = new T.Group();
  crew.visible = false;
  const screen = new T.Mesh(
    disposables.track(new T.PlaneGeometry(1, 0.5625)),
    disposables.track(new T.MeshBasicMaterial()),
  );
  room.add(screen);
  scene.add(room, crew);
  screen.position.z = -2;
  screen.visible = false;
  const present = vi.fn<(photo: T.Texture | null) => void>();
  const feed = {
    screen,
    hide: [room, crew],
    channel: 0,
    focused: false,
    aim: vi.fn<(eye: T.PerspectiveCamera) => void>(),
    present,
    cycle: vi.fn<CameraFeed['cycle']>(),
  } satisfies CameraFeed;
  const sunLight = new T.DirectionalLight();
  const createMonitorNode = vi.fn<AtmosphereCloudsHandle['createMonitorNode']>(() => vec4(1));
  const monitor = createCameraMonitor(
    { scene, camera, renderer, disposables },
    { sunLight, createMonitorNode },
  );
  const render = vi.spyOn(renderer, 'render').mockImplementation(() => {});
  onTestFinished(() => {
    disposables.dispose();
    vi.restoreAllMocks();
    return renderer.dispose();
  });
  return {
    renderer,
    camera,
    room,
    crew,
    screen,
    feed,
    monitor,
    render,
    createMonitorNode,
    disposables,
    sunLight,
  };
}

it('allocates only on a visible front face, skipping other rooms, offscreen and back-facing panels', () => {
  const { room, screen, feed, monitor, createMonitorNode, render, disposables } = station();
  monitor(undefined, 0);
  room.visible = false;
  monitor(feed, 1);
  room.visible = true;
  screen.position.x = 23;
  monitor(feed, 2);
  screen.position.x = 0;
  screen.rotation.y = Math.PI;
  monitor(feed, 3);
  expect(createMonitorNode).not.toHaveBeenCalled();
  expect(render).not.toHaveBeenCalled();
  screen.rotation.y = 0;
  monitor(feed, 4);
  expect(feed.aim).toHaveBeenCalledOnce();
  expect(feed.present).toHaveBeenCalledWith(expect.objectContaining({ isTexture: true }));
  expect(render).toHaveBeenCalledTimes(2);
  expect(createMonitorNode).toHaveBeenCalledOnce();
  const other = { ...feed, present: vi.fn<CameraFeed['present']>() };
  monitor(other, 4);
  expect(feed.present).toHaveBeenLastCalledWith(null);
  expect(other.present).toHaveBeenCalledOnce();
  expect(createMonitorNode).toHaveBeenCalledOnce();
  disposables.dispose();
  expect(other.present).toHaveBeenCalledWith(null);
});

it('paces live video by simulation time, resolving a new channel or focus immediately', () => {
  const { renderer, camera, screen, monitor, feed, render } = station();
  const widths: number[] = [];
  render.mockImplementation((_scene, eye) => {
    expect(eye).not.toBe(camera);
    widths.push(renderer.getRenderTarget()!.width);
  });
  monitor(feed, 1);
  screen.visible = true;
  monitor(feed, 1);
  monitor(feed, 1.124);
  expect(widths).toEqual([640, 640]);
  monitor(feed, 1.125);
  feed.channel = 1;
  monitor(feed, 1.125);
  expect(feed.aim).toHaveBeenCalledTimes(3);
  const close = { ...feed, focused: true };
  monitor(close, 1.125);
  expect(widths.slice(-2)).toEqual([2560, 1280]);
  monitor(close, 1.125 + 1 / 15 - 0.001);
  expect(feed.aim).toHaveBeenCalledTimes(4);
  monitor(close, 1.125 + 1 / 15);
  renderer.setSize(3840, 2160, false);
  monitor(close, 0);
  expect(widths.slice(-2)).toEqual([2816, 1408]);
  expect(feed.aim).toHaveBeenCalledTimes(6);
  monitor(feed, 0);
  expect(widths.slice(-2)).toEqual([640, 640]);
  monitor(undefined, 0);
  expect(feed.present).toHaveBeenLastCalledWith(null);
});

it.each([60, 90, 144])(
  'keeps a stable feed at a %i Hz render cadence without accumulating drift',
  (hz) => {
    const { monitor, feed, screen, disposables } = station();
    screen.visible = true;
    for (const focus of [false, true]) {
      const active = { ...feed, focused: focus };
      feed.aim.mockClear();
      const times: number[] = [];
      for (let i = 0; i < hz * 3; i++) {
        const n = feed.aim.mock.calls.length;
        monitor(active, i / hz);
        if (feed.aim.mock.calls.length !== n) times.push(i);
      }
      const fps = focus ? 15 : 8;
      expect(times).toEqual(Array.from({ length: fps * 3 }, (_, i) => Math.ceil((i * hz) / fps)));
      const count = times.length;
      monitor(active, 19.32);
      monitor(active, 19.32);
      monitor(active, 19.32 + 0.5 / fps);
      expect(feed.aim).toHaveBeenCalledTimes(count + 1);
    }
    disposables.dispose();
  },
);

it('restores the main camera pass, visibility and pending shadow update after a failed composite', () => {
  const { renderer, room, crew, sunLight, monitor, feed, render, disposables } = station();
  const target = disposables.track(new T.RenderTarget(32, 32));
  renderer.setRenderTarget(target);
  renderer.autoClear = false;
  renderer.setClearColor(0x332211, 0.6);
  sunLight.shadow.needsUpdate = true;
  render
    .mockImplementationOnce(() => {
      expect(renderer.getRenderTarget()).not.toBe(target);
      expect(room.visible).toBe(false);
      expect(crew.visible).toBe(false);
      expect(sunLight.shadow.autoUpdate || sunLight.shadow.needsUpdate).toBe(false);
    })
    .mockImplementationOnce(() => {
      throw new Error('display interrupted');
    });
  expect(() => monitor(feed, 0.5)).toThrow('display interrupted');
  expect(feed.present).not.toHaveBeenCalled();
  expect(room.visible).toBe(true);
  expect(crew.visible).toBe(false);
  expect(sunLight.shadow.autoUpdate && sunLight.shadow.needsUpdate).toBe(true);
  expect(renderer.getRenderTarget()).toBe(target);
  expect(renderer.autoClear).toBe(false);
  expect(renderer.getClearAlpha()).toBe(0.6);
  expect(renderer.getClearColor(new T.Color()).getHex()).toBe(0x332211);
  monitor(feed, 0.5);
  expect(feed.present).toHaveBeenCalledOnce();
});
