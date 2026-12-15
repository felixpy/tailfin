import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StudioPlayer } from '@/audio/studio';
import { createCabinRadio } from '@/audio/cabin-radio';
import { arrange } from '@/audio/score';
import { RADIO_STATIONS } from '@/config/radio.catalog';
import {
  createFlightQuality,
  FLIGHT_BUDGETS,
  QUALITY_LEVELS,
  type QualityMode,
} from '@engine/core/flight-quality';
import { buildDischarge } from '@/atmosphere/weather/leader';
import { sampleStormFlash } from '@/atmosphere/weather-lighting';
import { Vector3 } from 'three/webgpu';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Adaptive rendering', () => {
  function benchmark(initial: QualityMode = 'auto') {
    const changes = vi.fn<Parameters<typeof createFlightQuality>[0]>();
    const q = createFlightQuality(changes, initial);
    function feed(ms: number, count = 90) {
      for (let f = 0; f < count; f++) q.observe(ms);
      return q.status();
    }
    return { ...q, feed, changes };
  }
  it('ignores pauses, shader warmup and occasional streaming stalls', () => {
    const { feed, changes, status } = benchmark();
    expect(changes).toHaveBeenCalledWith(status(), FLIGHT_BUDGETS.high);
    for (const ms of [0, NaN, Infinity, 201, 1000]) feed(ms, 220);
    expect(status().measuredMs).toBeNull();
    feed(50, 76);
    feed(16, 68);
    expect(feed(110, 22)).toMatchObject({ measuredMs: 16, level: 'high' });
    expect(feed(33).level).toBe('high');
    expect(feed(33).level).toBe('balanced');
    expect(feed(14, 900).level).toBe('balanced');
    expect(feed(14, 1200).level).toBe('high');
  });
  it('recovers from sustained overload and never overrides the selected profile', () => {
    const { select, feed } = benchmark();
    expect(feed(65, 520).level).toBe('performance');
    for (const name of QUALITY_LEVELS) {
      select(name);
      expect(feed(60, 360).level).toBe(name);
      expect(feed(9, 800).level).toBe(name);
    }
    select('auto');
    expect(feed(58, 140).level).toBe('high');
  });
});

describe('Lightning', () => {
  it('keeps the same world-space forks for both return strokes', () => {
    const origin = new Vector3(8241, 7100, -1193);
    const bolt = (id: number, imc = false) => buildDischarge(id, origin, 0, -1, imc, 2260, 14900);
    expect(bolt(2).paths[0]).toEqual(bolt(2).paths[0]);
    expect(bolt(2).center).not.toEqual(bolt(3).center);
    expect(bolt(1, true).range).toBeLessThan(bolt(1).range);
    for (let i = 0; i < 36; i++) {
      const { paths } = bolt(i, i % 2 === 1);
      expect(paths.length).toBeGreaterThan(24);
      expect(paths.reduce((n, p) => n + p.length - 1, 0)).toBeLessThanOrEqual(4200);
      const points = new Set(paths.flatMap((path) => path.slice(1).map((node) => node.position)));
      for (const path of paths.slice(1)) expect(points.has(path[0]!.position)).toBe(true);
      expect(
        paths.every((p) =>
          p.every(
            (v, j) =>
              Number.isFinite(v.position.lengthSq()) &&
              v.energy >= 0 &&
              (!j || v.progress > p[j - 1]!.progress),
          ),
        ),
      ).toBe(true);
    }
    expect(origin.toArray()).toEqual([8241, 7100, -1193]);
  });
  it('keeps reduced flashes smooth and single-peaked at 120 Hz', () => {
    const samples = Array.from({ length: 240 }, (_, i) => sampleStormFlash(3 + i / 120));
    const peak = Math.max(...samples.map((t) => t.soft));
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(0.07);
    expect(samples.every((v, i) => !i || Math.abs(v.soft - samples[i - 1]!.soft) < 0.006)).toBe(
      true,
    );
    expect(
      samples.filter((v, i) => v.channel > 0.67 && samples[i - 1]!.channel <= 0.67),
    ).toHaveLength(2);
  });
});

describe('Music and radio', () => {
  it('schedules complete, varied scores without invalid envelopes', () => {
    const programs = RADIO_STATIONS.flatMap((s) => (s.program ? [s.program] : []));
    expect(new Set(programs).size).toBe(4);
    for (const program of programs) {
      const bars = Array.from({ length: 96 }, (_, i) => arrange(program, i));
      const notes = bars.flatMap((bar) => bar.notes);
      expect(notes.length).toBeGreaterThan(420);
      expect(bars.every((bar) => Number.isFinite(bar.beatSeconds) && bar.beatSeconds > 0)).toBe(
        true,
      );
      expect(
        notes.every(
          (n) =>
            n.beat >= 0 &&
            n.beat < 4 &&
            n.pan >= -1 &&
            n.pan <= 1 &&
            n.hold > 0 &&
            n.velocity > 0 &&
            n.velocity <= 1 &&
            n.pitch > 0 &&
            n.pitch <= 127,
        ),
      ).toBe(true);
      expect(new Set(notes.map((n) => n.pitch)).size).toBeGreaterThan(8);
    }
  });

  function setup() {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    const streams: Stream[] = [];
    class Stream extends EventTarget {
      src = '';
      muted = false;
      volume = 0;
      readyState = 0;
      constructor() {
        super();
        streams.push(this);
      }
      play = () => new Promise<void>(() => {});
      pause = vi.fn<HTMLAudioElement['pause']>();
      removeAttribute = vi.fn<HTMLAudioElement['removeAttribute']>();
      load = vi.fn<HTMLAudioElement['load']>();
    }
    vi.stubGlobal('Audio', Stream);
    const studio = {
      start: vi.fn<StudioPlayer['start']>(async () => {}),
      stop: vi.fn<StudioPlayer['stop']>(),
      volume: vi.fn<StudioPlayer['volume']>(),
      dispose: vi.fn<StudioPlayer['dispose']>(),
    };
    const publish = vi.fn<() => void>();
    const radio = createCabinRadio(
      () => false,
      publish,
      () => studio,
    );
    return { streams, studio, radio, publish };
  }
  it('discards late stream events and pending local playback when switching stations', async () => {
    const { radio, streams, studio, publish } = setup();
    radio.setRadioStation('swiss-jazz');
    const old = streams[0]!;
    radio.setRadioStation('first-light');
    radio.setRadioStation('swiss-classic');
    old.dispatchEvent(new Event('playing'));
    old.dispatchEvent(new Event('error'));
    await Promise.resolve();
    expect(old.pause).toHaveBeenCalledOnce();
    expect(radio.getRadioState()).toMatchObject({
      stationId: 'swiss-classic',
      state: 'connecting',
    });
    streams[1]!.dispatchEvent(new Event('playing'));
    vi.advanceTimersByTime(15000);
    expect(radio.getRadioState().state).toBe('playing');
    radio.syncMuteAndPlayback(true);
    expect(streams[1]!.muted).toBe(true);
    radio.dispose();
    expect(studio.dispose).toHaveBeenCalledOnce();
    publish.mockClear();
    streams[1]!.dispatchEvent(new Event('waiting'));
    vi.runAllTimers();
    expect(publish).not.toHaveBeenCalled();
  });
  it('expires stalled stations and still plays the local programme', async () => {
    const { radio, streams, studio } = setup();
    radio.setRadioStation('radio-paradise');
    streams[0]!.dispatchEvent(new Event('waiting'));
    vi.advanceTimersByTime(14050);
    streams[0]!.dispatchEvent(new Event('playing'));
    expect(radio.getRadioState().state).toBe('error');
    radio.setRadioStation('driftwood');
    await Promise.resolve();
    expect(studio.start).toHaveBeenCalledWith('driftwood');
    expect(radio.getRadioState().state).toBe('playing');
    radio.setRadioStation('off');
    expect(radio.getRadioState().state).toBe('off');
    radio.dispose();
  });
});
