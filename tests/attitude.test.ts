import { afterEach, describe, expect, it, vi } from 'vitest';
import { DisposableBag } from '@engine/core/disposable';
import { createG1000Avionics } from '@/avionics/g1000-system';
import { createTransportDisplays } from '@/avionics/transport-displays';
import { LOAD_COUNT, releaseTime } from '@/gameplay/airdrop';
import { createInitialTelemetry } from '@/simulation/flight-atmosphere';

afterEach(() => vi.unstubAllGlobals());

function traceInstruments(labels?: string[]) {
  const angles: number[] = [];
  const noop = () => {};
  vi.stubGlobal('document', {
    createElement() {
      const canvas = { width: 0, height: 0, getContext: () => ctx };
      const scales: number[] = [];
      let scaleY = 1;
      const ctx = new Proxy(
        {
          fillText(value: string) {
            if (canvas.width === 3072 && canvas.height === 384) labels?.push(value);
          },
          save() {
            scales.push(scaleY);
          },
          restore() {
            scaleY = scales.pop() ?? 1;
          },
          scale(x: number, y: number) {
            scaleY *= y / x;
          },
          rotate(a: number) {
            // Project texture coordinates back to the actual glass in the aircraft mesh.
            const aspect =
              canvas.width === 3072
                ? 273 / 384 / (279 / 512)
                : canvas.width === 2560
                  ? 302 / 384 / (419 / 512)
                  : canvas.width === 1024
                    ? 202 / 640 / (310 / 1024)
                    : 26 / 59 / (61 / 140);
            if (scaleY !== 1)
              angles.push(
                (-Math.atan2(Math.sin(a) * scaleY * aspect, Math.cos(a)) * 180) / Math.PI,
              );
          },
          createLinearGradient: () => ({ addColorStop: noop }),
          createRadialGradient: () => ({ addColorStop: noop }),
        },
        { get: (target, prop): unknown => Reflect.get(target, prop) ?? noop },
      );
      return canvas;
    },
  });
  return angles;
}

describe('Attitude under motion', () => {
  it('tracks transport attitude and shows the exact cargo count on a paused release frame', () => {
    const labels: string[] = [];
    const angles = traceInstruments(labels);
    const frame = createInitialTelemetry('swiss-alps', 0.7);
    const bag = new DisposableBag();
    const deck = createTransportDisplays(bag, '00171');
    const last = releaseTime(LOAD_COUNT - 1);
    const render = (time: number, busy = true) => {
      labels.length = angles.length = 0;
      deck.update(frame, time, false, { busy, following: false, elapsedSeconds: time });
    };
    try {
      render(last - 0.01);
      expect(labels.slice(-2)).toEqual(['ON BOARD', '01']);
      render(last);
      expect(labels.slice(-2)).toEqual(['ON BOARD', '00']);
      const version = deck.screen.version;
      render(last);
      expect(deck.screen.version).toBe(version);
      frame.rollDeg = -16.5;
      render(last + 0.01);
      expect(angles).toHaveLength(2);
      for (const angle of angles) expect(angle).toBeCloseTo(frame.rollDeg, 6);
      render(last + 0.01, false);
      expect(labels).toContain('FLIGHT');
      expect(labels).not.toContain('AIRDROP');
    } finally {
      bag.dispose();
    }
  });
  it('updates standby and primary instruments between map frames and after re-entry', () => {
    const angles = traceInstruments();
    const system = createG1000Avionics();
    const frame = createInitialTelemetry('swiss-alps', 0.7);
    try {
      system.update(0, 0, frame);
      const map = system.mfdTexture.version;
      const primary = system.pfdTexture.version;
      for (const roll of [28.4, 0, -19.6]) {
        angles.length = 0;
        frame.rollDeg = roll;
        system.update(0.01, 0.01, frame);
        expect(angles).toHaveLength(3);
        for (const indicated of angles) expect(indicated).toBeCloseTo(roll, 6);
        expect(system.mfdTexture.version).toBe(map);
      }
      frame.pitchDeg += 3;
      system.update(0.01, 0.04, frame);
      expect(system.pfdTexture.version).toBe(primary + 4);
      system.update(0.011, 0.051, frame);
      expect(system.mfdTexture.version).toBe(map + 1);
      frame.rollDeg = -9;
      system.update(0.01, 0.061, frame, false);
      expect(system.pfdTexture.version).toBe(primary + 5);
      system.update(0.01, 0.071, frame);
      expect(system.pfdTexture.version).toBe(primary + 6);
    } finally {
      system.dispose();
    }
  });
});
