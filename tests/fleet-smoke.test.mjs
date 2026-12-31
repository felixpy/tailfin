// @vitest-environment jsdom
import { runInNewContext } from 'node:vm';
import { act, cleanup, render } from '@testing-library/react';
import { createElement as h, useState } from 'react';
import { Group, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { afterEach, beforeAll, expect, it, onTestFinished, vi } from 'vitest';
import { DisposableBag } from '@engine/core/disposable';
import { FlightContext } from '@engine/core/FlightContext';
import { TelemetryStore } from '@engine/core/telemetry';
import { ViewportControlStore } from '@engine/core/viewport-controls';
import { createActionView } from '@/app/action-view';
import { createFlightActors } from '@/app/flight-actors';
import { useStageBridge } from '@/app/use-stage-bridge';
import { createCaps } from '@/aircraft/models/sr22t/caps';
import { passengerSequence } from '@/aircraft/models/a350/passenger';
import { createAirdrop } from '@/aircraft/models/c17/airdrop';
import { createLaunch } from '@/aircraft/models/an225/launch';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { FLEET, vehicleSpec } from '@/config/fleet.catalog';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { orbitalActivities } from '@/plugins/builtin/selene/activities';
import { createPark } from '@/plugins/builtin/skypark/activities';
import { layout as corona } from '@/plugins/builtin/skypark/corona-layout';
import { layout as gate } from '@/plugins/builtin/skypark/sky-gate-layout';
import { layout as nadir } from '@/plugins/builtin/skypark/nadir-layout';
import { createBreath } from '@/plugins/builtin/wyverns/breath';
import { FlightHub } from '@/ui/FlightHub';
import { loadTestModel } from './glb';
import { actionProbe, checkFleetAction } from '../scripts/playtest-flight.mjs';

vi.mock('@/ui/atlas/Destinations', () => ({ Destinations: () => null }));
vi.mock('@/ui/menu/ReleaseMenu', () => ({ ReleaseMenu: () => null }));
vi.mock('@/aircraft/models/a350/passenger-window', () => ({
  passengerWindow: () => ({ set() {} }),
}));
vi.mock('@/aircraft/models/a350/contrails', () => ({ contrails: () => ({ reset() {} }) }));
vi.mock('@/aircraft/models/c17/canopy', () => ({
  parachutes: () => ({
    create: () => ({ root: new Group(), webbing: new Group(), update() {}, detail() {} }),
    illuminate() {},
    paint() {},
  }),
}));
vi.mock('@/plugins/builtin/selene/room', () => ({
  createRoom: () => ({ root: new Group(), animate() {} }),
}));
vi.mock('@/plugins/builtin/selene/furniture', () => ({
  createFurniture: () => ({ root: new Group(), animate() {} }),
}));
vi.mock('@/plugins/sdk/orbital/elevator-model', () => ({
  createElevatorModel: () => ({ root: new Group(), eye: new Vector3(), animate() {} }),
}));
vi.mock('@/plugins/sdk/orbital/elevator-terminal', () => ({
  elevatorTerminals: () => ({ top: new Group(), base: new Group(), animate() {} }),
}));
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

beforeAll(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal() {
      this.open = true;
      this.querySelector('button')?.focus();
    },
    close() {
      this.open = false;
    },
  });
  Object.assign(HTMLElement.prototype, { scrollIntoView() {}, showPopover() {}, hidePopover() {} });
  Object.assign(Element.prototype, { getAnimations: () => [] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function actionFor(ctx, root, body, params) {
  const environment = { params, sampleElevation: ctx.sampleElevation, sampleCloudDensity: () => 0 };
  switch (ctx.id) {
    case 'c-17':
      return {
        action: createAirdrop(
          root,
          body,
          root.getObjectByName('ReliefPallet'),
          ctx.bag,
          environment,
        ),
      };
    case 'an-225':
      return { action: createLaunch(root, body, ctx.bag, environment) };
    case 'vesper':
      return createBreath(ctx);
    case 'sr22t':
      return { action: createCaps(root, body, ctx.bag, ctx.sampleElevation) };
    case 'a350-1000':
      return passengerSequence(root, body, ctx.bag, params, ctx.sampleElevation);
    case 'selene':
      return orbitalActivities(ctx, root);
    default:
      return createPark({ ...ctx, layout: { corona, nadir, 'sky-gate': gate }[ctx.id] }, root);
  }
}

function galleryCanvas() {
  const fillText = vi.fn();
  const drawImage = vi.fn();
  const contexts = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((kind) =>
    kind === '2d'
      ? {
          fillText,
          drawImage,
          fillRect() {},
          save() {},
          restore() {},
          translate() {},
          rotate() {},
          getImageData: (_x, _y, w, height) => ({ data: new Uint8ClampedArray(4 * w * height) }),
          putImageData() {},
          rect() {},
          clip() {},
          scale() {},
          arc() {},
          bezierCurveTo() {},
          quadraticCurveTo() {},
          fill() {},
          strokeRect() {},
          roundRect() {},
          closePath() {},
          createLinearGradient: () => ({ addColorStop() {} }),
          beginPath() {},
          moveTo() {},
          lineTo() {},
          stroke() {},
        }
      : null,
  );
  onTestFinished(() => contexts.mockRestore());
  return { fillText, drawImage };
}

function promenadePhotos() {
  vi.stubGlobal('fetch', async (url) => ({
    ok: String(url).includes('/assets/atlas/'),
    blob: async () => new Blob(['photo'], { type: 'image/webp' }),
  }));
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1024, height: 512, close() {} }));
}

function checkOrbitalSigns({ fillText }) {
  expect(fillText.mock.calls.map(([label]) => label)).toEqual(
    expect.arrayContaining(['MOONWAKE', 'DECK LIFT', 'Transfer gallery']),
  );
}

async function enterPromenade(probe, { fillText, drawImage }) {
  const { experiences } = await probe.call('getAircraftAction');
  const index = experiences.findIndex(({ id }) => id === 'promenade');
  expect(index).toBeGreaterThanOrEqual(0);
  fillText.mockClear();
  drawImage.mockClear();
  await probe.menu(experiences, index);
  const walk = await probe.step();
  expect(walk).toMatchObject({ activeExperience: 'promenade', activeView: 1, following: true });
  expect(fillText.mock.calls.map(([label]) => label)).toEqual(
    expect.arrayContaining(['N01', 'CABINS', 'LIFT', 'Oolong']),
  );
  expect(drawImage).toHaveBeenCalledTimes(4);
  expect(drawImage.mock.calls.map((args) => args[6]).toSorted((a, b) => a - b)).toEqual([
    23, 396, 780, 1164,
  ]);
  await probe.quick(walk.prompt.label);
  await probe.tap('Digit2');
  expect(await probe.step()).toMatchObject({ activeView: 2, atWindow: true });
  await probe.tap('KeyF');
  expect((await probe.step()).following).toBe(false);
}

async function runFleet(id) {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const language = await createLanguageSession({
    saved: 'en',
    languages: ['en'],
    save: () => true,
  });
  const viewportControls = new ViewportControlStore();
  const telemetry = new TelemetryStore();
  const params = { ...DEFAULT_FLIGHT_SETTINGS, aircraft: id };
  const camera = new PerspectiveCamera(60, 16 / 9);
  vi.stubGlobal('ArrayBuffer', Buffer.alloc(0).buffer.constructor);
  const root = ['c-17', 'an-225', 'vesper'].includes(id) ? await loadTestModel(id) : new Group();
  const body = root.getObjectByName('Airframe') ?? new Group();
  if (!body.parent) root.add(body);
  const byName = new Map();
  root.traverse((node) => byName.set(node.name, node));
  const sampleElevation = () => 0;
  const { action, advance } = actionFor(
    {
      id,
      bag,
      sampleElevation,
      model: { scene: root, byName, getNode: (name) => byName.get(name) },
      reduceFlashes: () => false,
      lighting: { sunElevation: 30, sunAzimuth: 120 },
    },
    root,
    body,
    params,
  );
  const isPaused = () => viewportControls.state.paused;
  const view = createActionView(
    params,
    { action },
    () => true,
    isPaused,
    () => {},
  );
  const {
    session,
    flightDynamics: flight,
    aircraft,
  } = createFlightActors(
    {
      ...view.inputs,
      holdCarrier: () => !!action.holdCarrier,
      domElement: document.createElement('canvas'),
      sampleElevation,
      isPaused,
    },
    params,
    camera,
    () => ({ lat: 0, lon: -35 }),
    () => 0,
  );
  onTestFinished(() => session.dispose());
  flight.attachAircraft(root, id);
  const handle = {
    ...view.controls,
    setShot: view.releaseView,
    setActionCamera: (enabled) => {
      params.actionCamera = enabled;
    },
    setAutopilot: (enabled) => {
      params.autopilot = enabled;
    },
    teleportToLocation: (loc) =>
      flight.teleportToGlobalSpawn({ ...loc, altM: loc.recommendedAltM }),
    getAltitudeState: flight.getAltitudeState,
    getTelemetry: flight.getTelemetry,
    getTraffic: () => 'normal',
    canWave: () => false,
    getGamepadConnected: () => false,
  };
  viewportControls.registerDirectorActions(handle);
  function Frame() {
    const [controlsOpen, setControlsOpen] = useState(false);
    const [hudVisible, setHudVisible] = useState(true);
    const bridge = useStageBridge({ telemetry, viewportControls, setControlsOpen, setHudVisible });
    const chrome = {
      ...bridge,
      controlsOpen,
      setControlsOpen,
      hudVisible,
      setHudVisible,
      cleanCaptureMode: false,
    };
    return h(
      LanguageProvider,
      { session: language },
      h(
        FlightContext.Provider,
        { value: { chrome, telemetry, viewportControls } },
        h(FlightHub, {
          params,
          handle,
          telemetry: flight.getTelemetry(),
          nav: { isNavigating: false },
          quality: { mode: 'auto', level: 'high', measuredMs: null },
          radio: { stationId: params.radioStation, state: 'off', volume: 0 },
          toast: null,
          notify: () => {},
        }),
      ),
    );
  }
  const hub = render(h(Frame));
  let elapsed = 0,
    sinceUpdate = 0;
  viewportControls.registerFrameStepper(
    (seconds) => {
      const dt = Math.min(0.1, seconds) * viewportControls.state.timeScale;
      elapsed += dt;
      sinceUpdate += dt;
      session.step(dt, elapsed);
      advance?.({ dt, elapsed });
      if (action.step(dt, aircraft.velocity, { x: 0, z: 0 }, camera) || sinceUpdate >= 0.125) {
        sinceUpdate = 0;
        hub.rerender(h(Frame));
      }
    },
    () => {},
  );

  const cdp = {
    async eval(source) {
      let value;
      await act(async () => {
        value = await runInNewContext(source, { window, document });
      });
      return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    },
    async send(method, { type, key, code }) {
      expect(method).toBe('Input.dispatchKeyEvent');
      await act(async () => {
        document.activeElement.dispatchEvent(
          new KeyboardEvent(type.toLowerCase(), { key, code, bubbles: true, cancelable: true }),
        );
      });
    },
  };
  const probe = actionProbe(cdp, async (check, label) => {
    expect(await check(), label).toBeTruthy();
  });
  const canvas = id === 'nadir' || id === 'selene' ? galleryCanvas() : undefined;
  if (id === 'nadir') promenadePhotos();
  await checkFleetAction(probe, {
    id,
    shot: 1,
    action: FLEET[id].action,
    category: FLEET[id].category,
    primary: vehicleSpec(id)?.primary,
  });
  if (id === 'nadir') await enterPromenade(probe, canvas);
  if (id === 'selene') checkOrbitalSigns(canvas);
  expect(document.querySelector('dialog[open]')).toBeNull();
  expect(isPaused()).toBe(false);
  expect(viewportControls.state.timeScale).toBe(1);
}
it.each([
  'sr22t',
  'a350-1000',
  'c-17',
  'an-225',
  'vesper',
  'sky-gate',
  'corona',
  'nadir',
  'selene',
])('exercises the %s fleet probe through the real UI and action controller', runFleet);
