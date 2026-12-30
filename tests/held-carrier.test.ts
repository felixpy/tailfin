import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera } from 'three/webgpu';
import { createFlightActors } from '@/app/flight-actors';
import { DEFAULT_FLIGHT_SETTINGS } from '@/config/constants';
import { ElevatorRide } from '@/plugins/sdk/orbital/elevator-ride';
import { cabinWalk } from '@/plugins/sdk/orbital/elevator-walk';

const sessions = new Set<ReturnType<typeof createFlightActors>['session']>();
afterEach(() => {
  for (const session of sessions) session.dispose();
  sessions.clear();
  vi.unstubAllGlobals();
});

function board() {
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  vi.stubGlobal('HTMLElement', class extends EventTarget {});
  const ride = new ElevatorRide();
  const walk = cabinWalk();
  const flags = { aboard: true, paused: false };
  const drag = vi.fn<(x: number, y: number) => boolean>(() => true);
  const { session, aircraft, flightDynamics } = createFlightActors(
    {
      domElement: new EventTarget() as HTMLElement,
      isPaused: () => flags.paused,
      holdCarrier: () => flags.aboard,
      actionPilot: () => (flags.aboard ? ride : undefined),
      onAircraftAction: () => (ride.choosing ? ride.depart() : ride.openStops()),
      onActionDrag: drag,
      sampleElevation: () => 0,
    },
    { ...DEFAULT_FLIGHT_SETTINGS, aircraft: 'selene', targetAltitudeMeters: 380000 },
    new PerspectiveCamera(),
    () => ({ lat: 0, lon: 0 }),
    () => 0,
  );
  sessions.add(session);
  flightDynamics.attachAircraft(new Group(), 'selene');
  ride.board(aircraft.position);
  const start = aircraft.position.clone();
  const key = (code: string, down = true) =>
    events.dispatchEvent(
      Object.assign(new Event(down ? 'keydown' : 'keyup', { cancelable: true }), { code }),
    );
  let elapsed = 0;
  function step(dt = 1 / 60) {
    elapsed += dt;
    session.step(dt, elapsed);
    ride.advance(dt, aircraft.position);
    walk.step(ride, 0, dt);
  }
  return { start, aircraft, ride, walk, flags, step, key, drag };
}

describe('held carrier input', () => {
  it('samples every fresh destination keypress and walks after launch while Selene stays fixed', () => {
    const { start, aircraft, ride, walk, flags, key, step } = board();
    key('KeyD');
    for (let i = 0; i < 10; i++) step();
    key('KeyD', false);
    step();
    expect(walk.foot.x).toBeGreaterThan(0);
    expect(ride.selected).toBe(false);
    key('KeyF');
    step();
    key('KeyF', false);
    step();
    expect(ride.choosing).toBe(true);
    key('KeyD');
    key('KeyD', false);
    step(0);
    expect(ride.selected).toBe(false);
    step();
    expect(ride.selected).toBe(true);
    expect(ride.stop.id).toBe('sky-gate');
    step();
    key('KeyD');
    key('KeyD', false);
    step();
    expect(ride.stop.id).toBe('corona');
    step();
    key('ArrowRight');
    step();
    step();
    expect(ride.stop.id).toBe('nadir');
    key('KeyF');
    step();
    expect(ride.departed).toBe(true);
    expect(ride.strafe).toBe(0);
    key('ArrowRight', false);
    step();
    const launch = walk.foot.clone();
    key('KeyW');
    key('KeyA');
    key('KeyQ');
    for (let i = 0; i < 30; i++) step();
    expect(ride.turn).toBe(-1);
    expect(walk.foot.x - launch.x).toBeLessThan(-0.3);
    expect(walk.foot.z - launch.z).toBeLessThan(-0.3);
    expect(ride.stop.id).toBe('nadir');
    expect(aircraft.position).toEqual(start);
    flags.aboard = false;
    step();
    expect(aircraft.position.distanceTo(start)).toBeGreaterThan(100);
  });

  it('resumes held-carrier steering and look after releasing the pause-menu stick', () => {
    const { ride, flags, drag, step, key } = board();
    expect(ride.openStops()).toBe(true);
    const pad = {
      connected: true,
      mapping: 'standard',
      index: 0,
      axes: [-1, 0, 1, -1],
      buttons: [],
    };
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    flags.paused = true;
    key('KeyD');
    step(0);
    expect(ride.stop.id).toBe('sky-gate');
    expect(drag).not.toHaveBeenCalled();
    flags.paused = false;
    step(1 / 60);
    expect(ride.stop.id).toBe('sky-gate');
    expect(drag).not.toHaveBeenCalled();
    pad.axes = [0, 0, 0, 0];
    step(1 / 60);
    pad.axes = [-1, 0, 1, -1];
    step(1 / 60);
    expect(ride.stop.id).toBe('nadir');
    expect(drag).toHaveBeenCalledExactlyOnceWith(320 / 60, -320 / 60);
  });
});
