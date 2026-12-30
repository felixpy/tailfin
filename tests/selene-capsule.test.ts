import { describe, expect, it } from 'vitest';
import { Group, MathUtils } from 'three/webgpu';
import { CapsuleFlight, shieldDepth } from '@/plugins/builtin/selene/capsule-flight';

const point = { lat: 46.55, lon: 8 };
function separate(heading: number) {
  const ship = new Group();
  ship.position.set(0, 380000, 0);
  ship.rotation.y = -heading * MathUtils.DEG2RAD;
  const ride = new CapsuleFlight();
  ride.launch(ship);
  ride.geo(point);
  return ride;
}

describe('Selene guided return', () => {
  it('carries the local course over the Arctic instead of clamping the map at the pole', () => {
    const flight = separate(341);
    let north = 0,
      maxChange = 0;
    for (let i = 0; i < 60 * 60; i++) {
      const prev = flight.course;
      flight.advance(1 / 60);
      const location = flight.geo({ lat: point.lat + i / 3600, lon: point.lon });
      north = Math.max(north, location.lat);
      maxChange = Math.max(maxChange, Math.abs(flight.course - prev));
    }
    expect(north).toBeGreaterThan(75);
    expect(north).toBeLessThan(80);
    expect(maxChange).toBeLessThan(0.006);
    const current = flight.geo(point);
    expect(current.lat).toBeLessThan(60);
    expect(current.lon).toBeLessThan(-130);
    expect(flight.course).toBeGreaterThan(2.6);
  });

  it.each([
    ['sky-gate', 12_000, false],
    ['sky-gate', 12_000, true],
    ['corona', 10_500, true],
    ['nadir', 11_500, false],
  ] as const)('holds the %s recovery point at %i m, manual = %s', (id, deckHeight, manual) => {
    const flight = separate(0);
    expect(flight.choice.choose(id)).toBe(true);
    expect(flight.deploy(false)).toBe(false);
    flight.advance(82);
    expect(flight.canDeploy).toBe(true);
    const deck = flight.deckZ;
    if (manual) flight.deploy(false);
    expect(flight.deckZ).toBeCloseTo(deck);
    flight.advance(60);
    expect(flight.landed).toBe(true);
    expect(flight.automatic).toBe(!manual);
    expect(flight.range).toBe(0);
    expect(flight.altitude).toBe(deckHeight + shieldDepth);
    expect(flight.position.y).toBe(deckHeight + shieldDepth);
    expect(flight.velocity.length()).toBe(0);
    expect(flight.distance).toBeLessThan(40);
    const landed = flight.geo(point);
    flight.advance(10);
    expect(flight.geo({ lat: 50, lon: 42 })).toEqual(landed);
  });
});
