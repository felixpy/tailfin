import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAMERA_SHOTS } from '@/config/constants';
import {
  APP_KEYS,
  FLIGHT_KEYS,
  STANDARD_PAD,
  flightShortcuts,
  gamepadShortcuts,
} from '@/config/flight-controls';

describe('flight control bindings', () => {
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

  it.each(['README.md', 'README.zh-CN.md'])(
    'pairs the same keyboard and controller actions in %s',
    (file) => {
      const rows = readFileSync(file, 'utf8')
        .replaceAll(/<\/?kbd>|`|\*|\/|\|/g, ' ')
        .split('\n')
        .map((line) => ` ${line.replaceAll(/\s+/g, ' ')} `);
      const controller = new Map<string, string>(
        gamepadShortcuts(true).map(([key, action]) => [action, key]),
      );
      for (const [keyboard, action] of flightShortcuts(true)) {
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
