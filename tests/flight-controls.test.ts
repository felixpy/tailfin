import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { flightSystems } from '@/config/fleet.catalog';
import { CAMERA_SHOTS } from '@/config/constants';
import {
  APP_KEYS,
  FLIGHT_KEYS,
  STANDARD_PAD,
  flightShortcuts,
  gamepadShortcuts,
} from '@/config/flight-controls';

describe('flight control bindings', () => {
  const jet = flightSystems('c-17');
  const mount = flightSystems('vesper');
  it('lists only the controls declared by the active profile', () => {
    for (const bindings of [flightShortcuts, gamepadShortcuts]) {
      const free = bindings({ flaps: false, retractableGear: true, autopilot: false }).map(
        ([, action]) => action,
      );
      expect(free).toContain('keys.gear');
      expect(free).not.toContain('flight.flaps');
      expect(free).not.toContain('flight.auto');
      expect(bindings(mount).map(([, action]) => action)).not.toContain('keys.gear');
    }
  });
  it('uses distinct physical keys, axes and buttons for simultaneous actions', () => {
    const codes = [
      ...Object.values(APP_KEYS),
      ...Object.values(FLIGHT_KEYS).flat(),
      ...CAMERA_SHOTS.map((shot) => `Digit${shot.id}`),
    ];
    const buttons = Object.values(STANDARD_PAD).filter((binding) => 'button' in binding);
    const axes = Object.values(STANDARD_PAD).flatMap((binding) =>
      'button' in binding ? [] : [binding.x, binding.y],
    );
    for (const bindings of [
      codes,
      axes,
      buttons.map((b) => b.button),
      buttons.map((b) => b.name),
    ]) {
      expect([...new Set<string | number>(bindings)]).toEqual(bindings);
    }
  });

  it('only advertises an action on equipped aircraft', () => {
    for (const binding of [flightShortcuts, gamepadShortcuts]) {
      expect(binding(jet)).not.toEqual(
        expect.arrayContaining([expect.arrayContaining(['action.airdrop'])]),
      );
    }
    expect(flightShortcuts(jet)).not.toContainEqual(['J', 'riding.wave']);
    expect(flightShortcuts(mount, null, true)).toContainEqual(['J', 'riding.wave']);
    expect(flightShortcuts(jet, 'airdrop')).toContainEqual(['V', 'action.airdrop']);
    expect(gamepadShortcuts(jet, 'airdrop')).toContainEqual(['D-pad ↓', 'action.airdrop']);
    expect(gamepadShortcuts(jet)).toContainEqual(['D-pad ↑', 'menu.photograph']);
  });

  it.each(['README.md', 'README.zh-CN.md'])(
    'pairs the same keyboard and controller actions in %s',
    (file) => {
      const rows = readFileSync(file, 'utf8')
        .replaceAll(/<\/?kbd>|`|\*|\/|\|/g, ' ')
        .split('\n')
        .map((line) => ` ${line.replaceAll(/\s+/g, ' ')} `);
      const controller = new Map<string, string>(
        gamepadShortcuts(jet, 'airdrop').map(([key, action]) => [action, key]),
      );
      for (const [keyboard, action] of flightShortcuts(jet, 'airdrop', true)) {
        const keys = [keyboard, controller.get(action)]
          .filter(Boolean)
          .join(' ')
          .replaceAll(' / ', ' ');
        expect(
          rows.some((row) => row.includes(` ${keys} `)),
          `Missing ${action} (${keys})`,
        ).toBe(true);
      }
    },
  );
});
