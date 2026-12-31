import { DisposableBag } from '@engine/core/disposable';
import {
  DataTexture,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { createActionView } from '@/app/action-view';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { createPark } from '@/plugins/builtin/skypark/activities';
import { bridgeCameras } from '@/plugins/builtin/skypark/bridge-cameras';
import { bridgeDisplayPose } from '@/plugins/builtin/skypark/bridge-display';
import { bridgeFeed } from '@/plugins/builtin/skypark/bridge-feed';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import type { ShipId } from '@/plugins/builtin/skypark/spec';
import type { Model } from '@/plugins/sdk';
import { bindFlightInputListeners } from '@/simulation/flight-input';

vi.mock(import('@/plugins/builtin/skypark/deck'), async (original) => ({
  ...(await original()),
  createDeck: () => new Group(),
}));
vi.mock('@/plugins/builtin/skypark/poses', () => ({
  createJumper: () => ({ root: new Group(), animate() {} }),
}));
vi.mock('@/plugins/builtin/skypark/canopy', () => ({
  createCanopy: () => ({ root: new Group(), animate() {} }),
}));

function station(id: ShipId) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const ship = new Group();
  ship.position.set(8200, 10900, -13600);
  ship.rotation.set(-0.09, 0.59, 0.1, 'YXZ');
  const { action, bridge, sound } = createPark(
    {
      id,
      bag,
      layout: { 'sky-gate': gate, corona, nadir }[id],
      model: {
        scene: new Group(),
        animations: [],
        gltf: {} as Model['gltf'],
        getNode: () => undefined,
        byName: new Map(),
      },
      sampleElevation: () => 0,
      lighting: { sunElevation: 12, sunAzimuth: 318 },
      reduceFlashes: () => false,
    },
    ship,
  );
  const panel = new Mesh(bag.track(new PlaneGeometry()), bag.track(new MeshBasicMaterial()));
  const tune = vi.fn<(index: number, code: string) => void>();
  const feed = bridgeFeed(
    ship,
    { root: new Group(), display: { panel, tune }, animate() {} },
    action.world,
    bridge,
  );
  const cut = vi.fn<() => void>(),
    helm = vi.fn<() => void>();
  const view = createActionView(
    { ...DEFAULT_FLIGHT_SETTINGS, aircraft: id, cameraMode: 'cockpit' },
    { action, feed },
    () => true,
    () => false,
    cut,
    helm,
  );
  const camera = new PerspectiveCamera(50, 16 / 9);
  const carrier = new Vector3(-137, 0, 92);
  const step = (dt = 1 / 60) => action.step(dt, carrier, { x: 0, z: 0 }, camera);
  const move = (pitchAxis = 0, rollAxis = 0) =>
    action.pilot!.control({
      pitchAxis,
      rollAxis,
      rudderAxis: 0,
      level: false,
      throttleAxis: 0,
    });
  const room = bridge.action.world;
  const foot = () => room.worldToLocal(action.pilot!.position.clone());
  return {
    action,
    view,
    ship,
    room,
    feed,
    panel,
    tune,
    bag,
    cut,
    helm,
    camera,
    carrier,
    step,
    move,
    foot,
    sound,
  };
}

function controls({ action, view }: ReturnType<typeof station>) {
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  vi.stubGlobal('HTMLElement', class extends EventTarget {});
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const device = {
    index: 0,
    id: 'Xbox',
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons,
  };
  vi.stubGlobal('navigator', { getGamepads: () => [device] });
  const select = vi.fn<Parameters<typeof bindFlightInputListeners>[0]['onSelectCameraMode']>();
  const photograph = vi.fn<() => void>();
  const input = bindFlightInputListeners({
    ...view.inputs,
    domElement: new EventTarget() as HTMLElement,
    isDisposed: () => false,
    isPaused: () => false,
    getLocomotion: () => action.pilot?.locomotion,
    getMotionTarget: view.inputs.actionPilot,
    characterButton: view.controls.characterButton,
    getCameraMode: () => (action.following ? 'action' : 'cockpit'),
    onSelectCameraMode: select,
    onPhotograph: photograph,
    onToggleAutopilot: vi.fn<() => void>(),
    onCycleFlaps: vi.fn<() => void>(),
    onPointerDrag: view.inputs.onActionDrag,
    onWheelZoom: view.inputs.onActionZoom,
  });
  onTestFinished(() => {
    input.dispose();
    vi.unstubAllGlobals();
  });
  function key(code: string, type = 'keydown', repeat = false) {
    events.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat }));
  }
  function pad(...pressed: number[]) {
    buttons.forEach((button, i) => {
      button.pressed = pressed.includes(i);
      button.value = Number(button.pressed);
    });
    return input.sampleGamepad();
  }
  return { key, pad, select, input, device, photograph };
}

describe.each(['sky-gate', 'corona', 'nadir'] as const)('%s bridge tour', (id) => {
  it('walks into range, keeps the overhead screen framed on a moving ship and steps back in place', () => {
    const { action, view, ship, room, feed, camera, carrier, step, move, foot } = station(id);
    expect(view.controls.startExperience('bridge')).toBe(true);
    expect(step()).toBe(true);
    expect(action.status()).toMatchObject({
      activeExperience: 'bridge',
      phase: 'bridge',
      perspective: 'third',
    });
    const start = foot();
    move(1);
    step(0.6);
    const stopped = foot();
    expect(stopped.z).toBeLessThan(start.z - 0.8);
    expect(action.inputCue).toBe('inspect');
    const wide = camera.fov;
    expect(view.triggerAircraftAction()).toBe(true);
    expect(action.status()).toMatchObject({ phase: 'monitor', activeView: 1 });
    expect(action.status().views).toHaveLength(4);
    expect(step(0.2)).toBe(false);
    const midway = camera.fov;
    expect(midway).toBeLessThan(wide);
    step(0.2);
    expect(camera.fov).toBeLessThan(midway);
    const { center, normal, width, height, pitch, yaw } = bridgeDisplayPose(id);
    ship.position.set(-9300, 7700, 18200);
    ship.rotation.set(0.16, -1.22, -0.08, 'YXZ');
    move(1, -1);
    view.inputs.onActionDrag(430, -230);
    view.inputs.onActionZoom(560);
    step();
    expect(foot().distanceTo(stopped)).toBeLessThan(1e-6);
    expect(action.pilot!.velocity).toEqual(carrier);
    expect(action.pilot!.photoSubject?.()).toBeUndefined();
    const eye = room.worldToLocal(camera.position.clone());
    expect(eye.sub(center).normalize().dot(normal)).toBeCloseTo(1, 6);
    const projected = room.localToWorld(center.clone()).project(camera);
    expect(Math.hypot(projected.x, projected.y)).toBeLessThan(1e-6);
    const corner = new Vector3(width / 2, height / 2, 0)
      .applyEuler(new Euler(pitch, yaw, 0, 'YXZ'))
      .add(center);
    for (const aspect of [9 / 16, 21 / 9, 16 / 9]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      step();
      const edge = room.localToWorld(corner.clone()).project(camera);
      expect(edge.z).toBeGreaterThan(0);
      expect(edge.z).toBeLessThan(1);
      expect(Math.max(edge.x, edge.y)).toBeGreaterThan(0.75);
      expect(Math.max(edge.x, edge.y)).toBeLessThan(0.95);
    }
    expect(view.triggerAircraftAction()).toBe(true);
    expect(action.status().phase).toBe('bridge');
    move(1);
    step(0.2);
    expect(feed.focused).toBe(true);
    step(0.2);
    expect(feed.focused).toBe(false);
    expect(camera.fov).toBeCloseTo(wide);
    expect(foot().distanceTo(stopped)).toBeLessThan(1e-6);
    move(1);
    step(2);
    expect(view.triggerAircraftAction()).toBe(false);
    expect(action.following).toBe(true);
  });

  it('reserves the arrows and number row for close viewing and keeps the cockpit channel on exit', () => {
    const rig = station(id);
    const { view, feed, action, cut, bag, panel, tune, ship } = rig;
    const { key, input, select } = controls(rig);
    key('BracketLeft');
    key('BracketLeft', 'keydown', true);
    key('BracketLeft', 'keyup');
    expect(feed.channel).toBe(3);
    view.controls.startExperience('bridge');
    key('BracketRight');
    key('Digit2');
    key('ArrowRight');
    expect(input.sampleKeys(1 / 60).has('ArrowRight')).toBe(true);
    key('ArrowRight', 'keyup');
    expect(feed.channel).toBe(3);
    key('KeyF');
    key('KeyF', 'keydown', true);
    key('KeyF', 'keyup');
    expect(action.status().activeView).toBe(4);
    key('ArrowRight');
    key('ArrowRight', 'keydown', true);
    expect(input.sampleKeys(1 / 60).has('ArrowRight')).toBe(false);
    expect(action.status().activeView).toBe(1);
    key('Digit3');
    key('Digit9');
    expect(feed.channel).toBe(2);
    expect(select).not.toHaveBeenCalled();
    expect(cut).toHaveBeenCalledTimes(1);
    const source = bridgeCameras[id][2]!;
    const camera = new PerspectiveCamera();
    feed.aim(camera);
    expect(
      ship.worldToLocal(camera.position.clone()).distanceTo(new Vector3(...source.eye)),
    ).toBeLessThan(1e-6);
    const frame = bag.track(new DataTexture());
    feed.present(frame);
    expect(panel.material.map).toBe(frame);
    expect(tune).toHaveBeenCalledWith(2, id === 'nadir' ? 'DOME' : 'DRIVE');
    key('KeyB');
    expect(action.status().phase).toBe('bridge');
    key('ArrowRight', 'keydown', true);
    key('ArrowRight', 'keyup');
    expect(feed.channel).toBe(2);
    expect(input.sampleKeys(1 / 60).has('ArrowRight')).toBe(false);
    view.controls.endExperience();
    key('BracketRight');
    expect(feed.channel).toBe(3);
  });

  it('tunes once per D-pad press across cockpit, walking, A to inspect and B to return', () => {
    const rig = station(id);
    const { view, action, feed } = rig;
    const { pad } = controls(rig);
    const menu = vi.fn<() => void>();
    view.controls.onExperienceMenu(menu);
    pad();
    expect(pad(15).rudderAxis).toBe(0);
    expect(feed.channel).toBe(1);
    view.controls.startExperience('bridge');
    expect(pad(15).rudderAxis).toBe(0);
    pad(15, 0);
    expect(action.status().phase).toBe('monitor');
    pad(15, 0);
    expect(feed.channel).toBe(1);
    pad();
    pad(14);
    pad(14);
    expect(feed.channel).toBe(0);
    pad(14, 1);
    expect(action.status().phase).toBe('bridge');
    pad(14, 1);
    expect(menu).not.toHaveBeenCalled();
    view.controls.endExperience();
    pad(14);
    expect(feed.channel).toBe(0);
    pad();
    pad(14);
    expect(feed.channel).toBe(3);
  });

  it('keeps a channel press out of walking yaw through A and F exits, without suppressing the sticks or shoulders', () => {
    const rig = station(id);
    const { view, action, feed, step } = rig;
    view.controls.startExperience('bridge');
    step();
    const { pad, key, device, photograph } = controls(rig);
    pad();
    pad(0);
    step(0.4);
    pad(14, 12);
    expect(feed.channel).toBe(3);
    pad(14, 0);
    step(0.4);
    expect(action.status().phase).toBe('bridge');
    device.axes[0] = 0.6;
    device.axes[2] = -0.8;
    const held = pad(14);
    expect(held.rudderAxis).toBe(0);
    expect(held.rollAxis).toBeGreaterThan(0);
    expect(held.lookX).toBeLessThan(0);
    expect(pad(14, 5).rudderAxis).toBe(1);
    expect(pad(15).rudderAxis).toBe(1);
    pad();
    expect(pad(14).rudderAxis).toBe(-1);
    pad();
    key('KeyF');
    key('KeyF', 'keyup');
    pad(15, 13);
    expect(feed.channel).toBe(0);
    key('KeyF');
    key('KeyF', 'keyup');
    expect(pad(15, 13).rudderAxis).toBe(0);
    pad(13);
    expect(action.status().phase).toBe('bridge');
    expect(photograph).not.toHaveBeenCalled();
    pad();
    pad(12);
    expect(photograph).toHaveBeenCalledOnce();
  });

  it('does not transfer a channel hold to a replacement pad or replay it on reconnect', () => {
    const rig = station(id);
    const { view, feed } = rig;
    const { pad, device } = controls(rig);
    pad();
    pad(14);
    expect(feed.channel).toBe(3);
    view.controls.startExperience('bridge');
    device.id = 'DualSense';
    expect(pad(14).rudderAxis).toBe(-1);
    view.triggerAircraftAction();
    pad();
    pad(15);
    expect(feed.channel).toBe(0);
    device.connected = false;
    expect(pad().rudderAxis).toBe(0);
    device.connected = true;
    pad(15);
    pad(15);
    expect(feed.channel).toBe(0);
    pad();
    pad(15);
    expect(feed.channel).toBe(1);
  });

  it('hands camera and input ownership to the jump deck, then hands flight back only at the helm', () => {
    const { action, view, feed, room, helm, step, foot, move, sound } = station(id);
    view.controls.startExperience('bridge');
    step();
    const previous = action.pilot!;
    view.triggerAircraftAction();
    view.controls.selectExperienceView(2);
    step(0.4);
    expect(feed.focused).toBe(true);
    expect(sound()).toBeDefined();
    expect(view.controls.startExperience('skydive')).toBe(true);
    expect(action.status()).toMatchObject({ activeExperience: 'skydive', phase: 'deck' });
    expect(room.visible).toBe(false);
    expect(room.children).toHaveLength(0);
    expect(feed.focused).toBe(false);
    expect(view.inputs.getChannelSelector()).toBeUndefined();
    expect(sound()).toBeUndefined();
    view.controls.startExperience('bridge');
    step();
    view.triggerAircraftAction();
    expect(previous.button?.('right', true)).toBe(false);
    expect(action.status().activeView).toBe(2);
    view.triggerAircraftAction();
    move(0, -Math.sign(foot().x));
    step(0.45);
    expect(action.inputCue).toBe('helm');
    expect(helm).not.toHaveBeenCalled();
    expect(view.triggerAircraftAction()).toBe(true);
    expect(helm).toHaveBeenCalledTimes(1);
    expect(action.status().phase).toBe('cruise');
    expect(action.pilot).toBeUndefined();
    expect(action.shadowFocus).toBeUndefined();
    expect(view.inputs.getChannelSelector()).toBeDefined();
  });
});
