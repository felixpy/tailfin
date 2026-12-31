import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { flightSystems } from '@/config/fleet.catalog';
import { CAMERA_SHOTS } from '@/config/constants';
import {
  APP_KEYS,
  FLIGHT_KEYS,
  SPORT_KEYS,
  SPORT_PAD,
  STANDARD_PAD,
  appShortcuts,
  flightShortcuts,
  gamepadShortcuts,
  padLabel,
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
    expect(flightShortcuts(jet, 'airdrop')).toContainEqual(['F', 'action.airdrop']);
    expect(gamepadShortcuts(jet, 'airdrop')).toContainEqual(['D-pad ↓', 'action.airdrop']);
    expect(gamepadShortcuts(jet)).toContainEqual(['D-pad ↑', 'menu.photograph']);
  });

  it.each([
    ['standard', 'X', 'B'],
    ['sony', '□', '○'],
  ] as const)(
    'keeps the %s shutter distinct from the activity light and flight systems',
    (layout, gear, flaps) => {
      expect(appShortcuts()).toContainEqual(['K', 'menu.photograph']);
      expect(STANDARD_PAD.photograph.button).toBe(12);
      expect(SPORT_KEYS.light).toBe('KeyT');
      expect(SPORT_PAD.light).toBe('gear');
      expect(padLabel(SPORT_PAD.light, layout)).toBe(gear);
      const equipped = gamepadShortcuts(jet, 'airdrop', layout);
      expect(equipped).toContainEqual([gear, 'keys.gear']);
      expect(equipped).toContainEqual(['D-pad ↓', 'action.airdrop']);
      expect(equipped).toContainEqual(['D-pad ↑', 'menu.photograph']);
      const fixed = gamepadShortcuts({ ...jet, retractableGear: false }, null, layout);
      expect(fixed).toContainEqual([`${flaps} / ${gear}`, 'flight.flaps']);
      expect(fixed).toContainEqual(['D-pad ↑', 'menu.photograph']);
    },
  );

  it.each(['README.md', 'README.zh-CN.md'])(
    'pairs the same keyboard and controller actions in %s',
    (file) => {
      const rows = readFileSync(file, 'utf8')
        .replaceAll(/<\/?kbd>|`|\*/g, '')
        .replaceAll('十字键', 'D-pad')
        .split('\n')
        .filter((line) => line.startsWith('|'))
        .map((line) => line.split('|').map((cell) => cell.trim().replaceAll(/\s+/g, ' ')));
      const shortcuts = [
        ...flightShortcuts(jet, 'airdrop', true),
        ...appShortcuts().filter(([, action]) => action === 'menu.photograph'),
      ];
      for (const layout of ['standard', 'sony'] as const) {
        const controller = new Map<string, string>(
          gamepadShortcuts(jet, 'airdrop', layout).map(([key, action]) => [action, key]),
        );
        for (const [keyboard, action] of shortcuts) {
          const row = rows.find((cells) => cells[2] === keyboard);
          expect(row, `Missing ${action} (${keyboard})`).toBeDefined();
          for (const key of controller.get(action)?.split(' / ') ?? []) {
            expect(` ${row?.[3]} `, `${action} (${layout})`).toContain(` ${key} `);
          }
        }
      }
    },
  );
});
