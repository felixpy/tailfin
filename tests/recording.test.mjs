import { runInNewContext } from 'node:vm';
import { lockFlight } from '../scripts/record-showcase/flight-capture.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { compileFormations } from '@/gameplay/airspace/formations';
import { airspace } from '@/plugins/catalog';
import { describe, expect, it } from 'vitest';
import {
  buildPlan,
  compilePlanTracks,
  SCENE_PRESETS,
} from '../scripts/record-showcase/profiles.mjs';
import { applyFrameDirector } from '../scripts/record-showcase/browser-recorder.mjs';
import { FLIGHT_KEYS } from '@/config/flight-controls';
import { parsePlan } from '../scripts/record-showcase/plan.mjs';
import { findLandmarkById } from '@/navigation/global-landmarks.catalog';
import { WEATHER_OPTIONS } from '@/config/weather.presets';
import { CAMERA_MODE_BY_SHOT, CAMERA_SHOTS } from '@/config/constants';
import {
  DEFAULT_AIRCRAFT,
  FLEET,
  isLiveryChoice,
  isRiderChoice,
  supportsCamera,
} from '@/config/fleet.catalog';
import { REGION_SPAWNS } from '@/config/regions.catalog';

describe('Formation director', () => {
  it('resolves every guest, action and lens in the mixed formation example', () => {
    const plan = parsePlan(JSON.parse(readFileSync('examples/formation.json', 'utf8')));
    const [vehicle] = plan.cues.find((c) => c.call === 'setAircraft').args;
    const [groups] = plan.cues.find((c) => c.call === 'setFormations').args;
    const cast = compileFormations(groups, vehicle, airspace);
    expect(cast.filter((c) => c.vehicle === 'c-17')).toHaveLength(5);
    expect(cast.filter((c) => c.vehicle === vehicle)).toHaveLength(2);
    for (const { call, args } of plan.cues) {
      if (!['actorCommand', 'watchActor'].includes(call) || args[0] === null) continue;
      const actor = cast.find((c) => c.id === args[0]);
      expect(actor).toBeDefined();
      const lens = call === 'watchActor' && args[1] !== 'group' ? args[1] : 'chase';
      expect(supportsCamera(actor.vehicle, lens)).toBe(true);
      expect(args[1] !== 'trigger' || FLEET[actor.vehicle].action).toBeTruthy();
    }
  });
  const group = { id: 'a', vehicle: 'sr22t', count: 2 };
  it('accepts an optional reproducible traffic seed', () => {
    const cue = { at: 0, call: 'setTraffic', args: ['high', 42] };
    expect(parsePlan({ duration: 1, cues: [cue] }).cues).toContainEqual(cue);
  });
  it('resolves actor IDs in frame order and rejects stale IDs before capture', () => {
    const cast = { at: 1, call: 'setFormations', args: [[{ ...group, includePlayer: true }]] };
    const watch = { at: 2, call: 'watchActor', args: ['a/2'] };
    const tracks = (...cues) => compilePlanTracks(parsePlan({ cues }), 30);
    expect(() => tracks(watch, cast)).not.toThrow();
    expect(() => tracks(cast, { ...watch, args: ['a/1'] })).toThrow('Unknown actor a/1');
    expect(() => tracks(cast, { at: 1.99, call: 'reset' }, watch)).toThrow('Unknown actor a/2');
    expect(() => tracks(cast, { at: 1.5, call: 'setAircraft', args: ['vesper'] }, watch)).toThrow(
      'Unknown actor a/2',
    );
    expect(() => tracks({ at: 0, call: 'setAircraft', args: ['c-17'] }, cast)).toThrow(
      'Unexpected player',
    );
  });
  it.each([
    ['watchActor', ['a/0', 'cockpit']],
    ['watchActor', ['a/3', 'free']],
    ['actorCommand', ['a/2', 'takeover']],
    ['setTraffic', ['constant']],
    ['setTraffic', ['high', -1]],
    ['setTraffic', ['low', 0.5]],
    ['setTraffic', ['normal', 0x100000000]],
    ['setFormations', [[group, group]]],
    ['setFormations', [[{ ...group, parent: 'a' }]]],
    ['setFormations', [[{ ...group, members: [{ offset: [0, 1] }] }]]],
    ['setFormations', [[{ ...group, includePlayer: true, members: [{ rider: null }] }]]],
  ])('rejects invalid %s arguments before launching Chrome', (call, args) => {
    expect(() => parsePlan({ duration: 1, cues: [{ at: 0, call, args }] })).toThrow(
      /Invalid flight plan/,
    );
  });
});

describe('Flight plans', () => {
  const examples = readdirSync('examples').filter((file) => file.endsWith('.json'));
  it.each(examples)('directs %s with registered aircraft, cameras and landmarks', (file) => {
    const plan = buildPlan({ planPath: 'examples/' + file });
    const tracks = compilePlanTracks(plan, 60);
    expect(tracks.totalFrames).toBe(Math.round(plan.duration * 60));
    const opening = tracks.instantByFrame.get(0);
    expect(opening.some((cue) => cue.call === 'setAircraft')).toBe(true);
    const take = opening.find(({ call }) => call === 'overfly' || call === 'teleportToLocation');
    expect(take?.spanMeters).toBeGreaterThanOrEqual(920);

    let aircraft = DEFAULT_AIRCRAFT;
    const checkShot = (shot) => {
      const mode = CAMERA_MODE_BY_SHOT[shot];
      expect(mode).toBeDefined();
      expect(supportsCamera(aircraft, mode), aircraft + ' / ' + mode).toBe(true);
    };
    const actions = [];
    const riders = [];
    const liveries = [];
    checkShot(plan.initialShot);
    for (const [, cues] of [...tracks.instantByFrame].toSorted(([a], [b]) => a - b)) {
      for (const { shot, call, args } of cues) {
        if (shot !== undefined) checkShot(shot);
        if (call === 'setAircraft') aircraft = args[0];
        expect(Object.hasOwn(FLEET, aircraft), aircraft).toBe(true);
        if (call === 'setLivery') liveries.push([aircraft, ...args]);
        if (call === 'setRider') riders.push([aircraft, ...args]);
        if (call === 'triggerAircraftAction') actions.push(aircraft);
        if (call !== 'overfly') continue;
        expect(findLandmarkById(args[0]), args[0]).toBeDefined();
        if (args[1] !== undefined) checkShot(args[1]);
      }
    }
    for (const [current, target, livery] of liveries) {
      expect(target).toBe(current);
      expect(isLiveryChoice(current, livery)).toBe(true);
    }
    for (const [current, target, rider] of riders) {
      expect(target).toBe(current);
      expect(isRiderChoice(current, rider)).toBe(true);
    }
    for (const id of actions) expect(FLEET[id].action, id).toBeTruthy();
  });
  it('accepts the built-in tour and every registered aircraft, region, camera and weather preset', () => {
    expect(parsePlan(SCENE_PRESETS.tailfin)).toEqual(SCENE_PRESETS.tailfin);
    const cues = [
      ...Object.keys(FLEET).map((id) => ({ call: 'setAircraft', args: [id] })),
      { call: 'setRider', args: ['vesper', 'robot'] },
      { at: 1, call: 'wave' },
      { call: 'setRider', args: ['vesper', null] },
      ...Object.keys(REGION_SPAWNS).map((id) => ({ call: 'setRegion', args: [id] })),
      ...WEATHER_OPTIONS.map(({ id }) => ({ call: 'setWeather', args: [id] })),
      ...CAMERA_SHOTS.map(({ id }) => ({ shot: id })),
    ];
    expect(parsePlan({ cues }, 2).duration).toBe(2);
  });
  it('replays a single uninterrupted control across out-of-order and overlapping holds', async () => {
    const plan = parsePlan({
      duration: 2,
      cues: [
        { at: 0.75, hold: 'D', duration: 0.75 },
        { at: 0.25, hold: 'D', duration: 0.7 },
        { at: 1.5, hold: 'A', duration: 0.001 },
      ],
    });
    for (const fps of [24, 60, 120]) {
      const tracks = compilePlanTracks(plan, fps);
      const events = [];
      for (let frame = 0; frame < tracks.totalFrames; frame++) {
        const send = (method, input) => {
          expect(method).toBe('Input.dispatchKeyEvent');
          events.push([frame, input.code, input.type]);
        };
        await applyFrameDirector({ send }, { ...tracks, frame });
      }
      expect(events).toEqual([
        [fps / 4, FLIGHT_KEYS.right[0], 'keyDown'],
        [fps * 1.5, FLIGHT_KEYS.right[0], 'keyUp'],
        [fps * 1.5, FLIGHT_KEYS.left[0], 'keyDown'],
        [fps * 1.5 + 1, FLIGHT_KEYS.left[0], 'keyUp'],
      ]);
    }
  });
  it('keeps Shift depressed across a continuous dive and climb, including simultaneous roll', async () => {
    const tracks = compilePlanTracks(
      parsePlan({
        duration: 3,
        cues: [
          { at: 0, hold: 'Shift+S', duration: 1 },
          { at: 0.5, hold: 'D', duration: 0.25 },
          { at: 1, hold: 'Shift+W', duration: 1 },
        ],
      }),
      60,
    );
    const events = [];
    for (let frame = 0; frame < tracks.totalFrames; frame++) {
      await applyFrameDirector(
        { send: (_, input) => events.push([frame, input.code, input.type, input.modifiers]) },
        { ...tracks, frame },
      );
    }
    expect(events).toEqual([
      [0, 'ShiftLeft', 'keyDown', 8],
      [0, 'KeyS', 'keyDown', 8],
      [30, 'KeyD', 'keyDown', 8],
      [45, 'KeyD', 'keyUp', 8],
      [60, 'KeyS', 'keyUp', 8],
      [60, 'KeyW', 'keyDown', 8],
      [120, 'ShiftLeft', 'keyUp', 0],
      [120, 'KeyW', 'keyUp', 0],
    ]);
  });
  it('eases the lens into a close-up without changing the final magnification', async () => {
    const tracks = compilePlanTracks(
      parsePlan({
        duration: 1.5,
        cues: [{ at: 0, zoom: -640, duration: 1, easing: 'smoothstep' }],
      }),
      60,
    );
    const steps = [];
    const send = (_, e) => steps.push(e.deltaY);
    for (let frame = 0; frame < tracks.totalFrames; frame++)
      await applyFrameDirector({ send }, { ...tracks, frame, centerX: 640, centerY: 360 });
    expect(steps).toHaveLength(60);
    expect(steps.reduce((a, b) => a + b, 0)).toBeCloseTo(-640);
    expect(steps[29]).toBeLessThan(steps[0]);
    expect(steps[0]).toBeCloseTo(steps[59]);
  });
  it('records right drags in viewport heights with a clean handoff from the orbit', async () => {
    const plan = parsePlan({
      duration: 1.5,
      cues: [
        { at: 0.5, duration: 0.5, pan: [-0.25, 0.125] },
        { at: 0, duration: 0.5, orbit: [100, -50] },
      ],
    });
    const tracks = compilePlanTracks(plan, 60);
    for (const height of [720, 2160]) {
      const edges = [];
      const send = (_, e) => {
        if (e.type !== 'mouseMoved') edges.push([e.button, e.buttons, e.x, e.y]);
      };
      for (let frame = 0; frame < tracks.totalFrames; frame++)
        await applyFrameDirector(
          { send },
          { ...tracks, frame, centerX: height, centerY: height / 2 },
        );
      expect(edges).toEqual([
        ['left', 1, height, height / 2],
        ['left', 0, height + 100, height / 2 - 50],
        ['right', 2, height, height / 2],
        ['right', 0, height * 0.75, height * 0.625],
      ]);
    }
    expect(() =>
      compilePlanTracks(
        parsePlan({
          cues: [
            { orbit: [60, 0], duration: 2 },
            { at: 1, pan: [1, 0] },
          ],
        }),
        60,
      ),
    ).toThrow(/overlap/);
  });
  it('requires complete day, night and cloud maps for an orbital take', async () => {
    const proof = {
      source: 'orbit',
      imagery: 3,
      atlasVersion: 'earth-orbit-v1',
      dem: 0,
      surface: 0,
    };
    const cdp = { eval: async () => proof };
    expect(await lockFlight(cdp, 8000)).toEqual(proof);
    proof.imagery = 2;
    await expect(lockFlight(cdp, 8000)).rejects.toThrow('Orbital maps failed');
    proof.imagery = 3;
    proof.source = 'terrain';
    await expect(lockFlight(cdp, 8000)).rejects.toThrow('Flight map failed');
  });

  it('locks a new view during a held input without consuming extra simulation time', async () => {
    const steps = [];
    const stage = {
      stepFrame: (dt = 1 / 60) => steps.push(dt),
      call: (method, span) => {
        expect(method).toBe('beginCaptureTake');
        return { atlasVersion: 3, imagery: 11, dem: 7, surface: 2, detailZoom: 14, span };
      },
    };
    const cdp = { eval: (source) => runInNewContext(source, { window: { __STAGE__: stage } }) };
    expect((await lockFlight(cdp, 19200)).span).toBe(19200);
    expect(steps).toEqual([0]);
  });

  it('rejects executable or malformed plan data before capture', () => {
    for (const cue of [
      { js: 'doSomething()' },
      { shot: 1, js: '' },
      { call: 'constructor' },
      { call: 'setRadio', args: ['live'] },
      { call: 'setAircraft', args: [{}] },
      {
        call: 'teleportToLocation',
        args: [{ label: 'Alps', lat: 46, lon: 8, exactAltitude: 'false' }],
      },
      { call: 'setRider', args: ['vesper', '../pilot'] },
      { call: 'setRider', args: ['vesper'] },
      { call: 'setWeather', args: ['unknown'] },
      { call: 'setLivery', args: ['vesper', '../rime'] },
      { hold: 'Shift+D', duration: 0.5 },
      { call: 'overfly', args: ['lofoten-islands', 9] },
      { call: 'wave', args: ['pilot'] },
      { call: 'triggerAircraftAction', args: ['airdrop'] },
      { call: 'setActionCamera', args: ['yes'] },
      { args: ['a'], shot: 2 },
      { shot: 1.5 },
      { pan: [1] },
      { pan: [0, Infinity] },
      { orbit: [10, 0], pan: [0, 0.2] },
      { orbit: [1] },
      { orbit: [false, 1] },
      { zoom: Infinity },
      { hold: 'D' },
      { hold: 'V', duration: 1 },
      { key: 'L', down: true },
      { hold: 'A', duration: 0 },
      { timeScale: 0 },
      { spanMeters: 919 },
      { spanMeters: 28001 },
      { at: -0.1, shot: 2 },
      { call: 'teleportToLocation', args: [{ lat: 3, lon: 5, label: 'A', source: 'unknown' }] },
    ])
      expect(() => parsePlan({ cues: [cue] })).toThrow(/Invalid flight plan/);
    for (const invalid of [
      null,
      [],
      { duration: 0 },
      { duration: Infinity },
      { cues: {} },
      { initialShot: 0 },
      { script: 'x' },
    ])
      expect(() => parsePlan(invalid)).toThrow(/Invalid flight plan/);
  });
});
