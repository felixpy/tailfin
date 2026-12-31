// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Vector3 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlightRuntime } from '@/contracts';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { poolControls } from '@/plugins/sdk/pool/controls';
import { waterDatum } from '@/plugins/sdk/pool/pool-entry';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { readCharacterInput, type CharacterMode } from '@/simulation/character-input';
import { bindFlightInputListeners } from '@/simulation/flight-input';
import { ActivityHud } from '@/ui/ActivityHud';
import { useEdgeTools } from '@/ui/use-edge-tools';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const contact = (pointerId: number) => ({ pointerId, pointerType: 'touch', button: 0 });
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function pool(x = 0, y = waterDatum, z = 0) {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const eye = new Vector3(x, y, z);
  const swimmer = poolMotion(eye, waterDatum);
  swimmer.reset();
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const drag = vi.fn<(dx: number, dy: number) => void>();
  let paused = false;
  let mode: CharacterMode | undefined = 'swim';
  let actor = {};
  const input = bindFlightInputListeners({
    domElement: canvas,
    isPaused: () => paused,
    isDisposed: () => false,
    getLocomotion: () => mode,
    getMotionTarget: () => actor,
    getCameraMode: () => 'action',
    onSelectCameraMode: () => {},
    onToggleAutopilot: () => {},
    onCycleFlaps: () => {},
    onPointerDrag: drag,
    onWheelZoom: () => {},
  });
  const characterButton = vi.fn<NonNullable<FlightRuntime['characterButton']>>(() => true);
  const handle = { holdMovement: input.holdMovement, characterButton } as unknown as FlightRuntime;
  const prompt = { label: { en: 'Return to ship' }, detail: { en: 'Walk and swim' } };
  function Layer({
    id = 'pool',
    view = 1,
    muted = false,
  }: {
    id?: string;
    view?: number;
    muted?: boolean;
  }) {
    const edge = useEdgeTools(true, true, muted);
    return (
      <div className="tf-ui" data-edge={edge}>
        <ActivityHud
          handle={handle}
          prompt={prompt}
          visible={false}
          muted={muted}
          status={{
            activeExperience: id,
            activeView: view,
            phase: 'swim',
            prompt,
            stroke: swimmer.cycle.style,
            perspective: 'first',
            pool: poolControls(swimmer, eye),
            depthM: swimmer.depth,
            following: true,
            busy: false,
            elapsedSeconds: 0,
          }}
        />
      </div>
    );
  }
  const renderLayer = (props = {}) => (
    <LanguageProvider session={session}>
      <Layer {...props} />
    </LanguageProvider>
  );
  const { container, rerender } = render(renderLayer());
  const refresh = (props = {}) => rerender(renderLayer(props));
  const sample = () =>
    readCharacterInput(mode ?? 'walk', input.sampleKeys(1 / 60), input.sampleGamepad()).controls;
  return {
    swimmer,
    input,
    sample,
    refresh,
    drag,
    canvas,
    characterButton,
    changeActor: () => {
      actor = {};
    },
    pause: (state: boolean) => {
      paused = state;
    },
    setMode: (next: CharacterMode | undefined) => {
      mode = next;
    },
    cue: () => container.querySelector('.tf-deck-prompt[data-visible]'),
    edge: () => container.querySelector('.tf-ui')?.getAttribute('data-edge'),
    tick: (time: number) => {
      swimmer.step(time, sample(), 0, 0);
      refresh();
    },
    [Symbol.dispose]() {
      input.dispose();
      canvas.remove();
    },
  };
}

describe('Pool movement controls', () => {
  it('walks in from the poolside, sinks, rises and keeps stroke and view within reach', async () => {
    using p = await pool(0, 1.562, 6.42);
    expect(screen.queryByRole('button', { name: 'Dive' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Surface' })).toBeNull();
    fireEvent.pointerDown(p.canvas, contact(1));
    fireEvent.pointerUp(p.canvas, contact(1));
    expect(p.edge()).toBe('touch');
    fireEvent.pointerDown(button('Move'), contact(2));
    act(() => {
      vi.advanceTimersByTime(4300);
    });
    expect(button('Move').getAttribute('aria-pressed')).toBe('true');
    p.tick(1.2);
    expect(p.swimmer.place).toBe('swim');
    fireEvent.pointerUp(button('Move'), contact(2));
    expect(p.edge()).toBe('touch');
    fireEvent.pointerDown(button('Dive'), contact(3));
    p.tick(0.8);
    const depth = p.swimmer.depth;
    expect(depth).toBeGreaterThan(0.4);
    fireEvent.pointerUp(button('Dive'), contact(3));
    fireEvent.pointerDown(button('Surface'), contact(4));
    p.tick(1.3);
    expect(p.swimmer.depth).toBeLessThan(depth);
    fireEvent.pointerUp(button('Surface'), contact(4));
    fireEvent.click(button(/Change stroke/));
    fireEvent.click(button(/Switch view/));
    expect(p.characterButton.mock.calls).toEqual([
      ['technique', true],
      ['technique', false],
      ['perspective', true],
      ['perspective', false],
    ]);
    act(() => {
      vi.advanceTimersByTime(4400);
    });
    expect(p.edge()).toBe('idle');
  });

  it('waits for the actual handhold before suggesting a climb', async () => {
    using p = await pool(-3.38, waterDatum + 0.14);
    expect(screen.queryByRole('button', { name: 'Hold to climb out' })).toBeNull();
    fireEvent.pointerDown(button('Surface'), contact(10));
    p.tick(0.4);
    expect(p.swimmer.place).toBe('swim');
  });

  it('keeps the climb prompt as long as the swimmer can reach the handhold', async () => {
    using p = await pool(-3.55);
    expect(p.cue()?.textContent).toContain('Hold to climb out');
    act(() => {
      vi.advanceTimersByTime(3900);
    });
    p.refresh();
    expect(p.cue()?.textContent).toContain('Hold to climb out');
    fireEvent.pointerDown(button('Dive'), contact(1));
    p.tick(0.4);
    fireEvent.pointerUp(button('Dive'), contact(1));
    expect(p.cue()).toBeNull();
    const up = button('Surface');
    fireEvent.pointerDown(up, contact(2));
    for (let i = 0; i < 20 && p.swimmer.depth > 0; i++) p.tick(0.05);
    fireEvent.pointerUp(up, contact(2));
    expect(p.cue()?.querySelector('kbd')?.textContent).toBe('R');
  });

  it('holds through a surfacing cue and releases as soon as the climb starts', async () => {
    using p = await pool(-3.55, waterDatum - 0.25);
    const up = button('Surface');
    fireEvent.pointerDown(up, contact(10));
    for (let i = 0; i < 20 && p.swimmer.depth > 0; i++) p.tick(0.05);
    expect(button('Hold to climb out')).toBe(up);
    expect(p.sample().throttleAxis).toBe(1);
    p.tick(0.35);
    expect(p.swimmer.place).toBe('climb');
    expect(screen.queryByRole('button', { name: 'Dive' })).toBeNull();
    expect(p.sample().throttleAxis).toBe(0);
  });

  it('keeps each contact independent from camera drag, opposite holds and physical keys', async () => {
    using p = await pool();
    const dive = button('Dive');
    fireEvent.pointerDown(button('Move'), contact(1));
    fireEvent.pointerDown(dive, contact(2));
    fireEvent.pointerDown(dive, contact(3));
    fireEvent.pointerDown(p.canvas, { ...contact(4), clientX: 3, clientY: 5 });
    fireEvent.pointerMove(p.canvas, { ...contact(4), clientX: 25, clientY: 17 });
    fireEvent.pointerUp(p.canvas, { ...contact(4), clientX: 3, clientY: 5 });
    expect(p.drag).toHaveBeenCalledWith(22, 12);
    expect(p.edge()).toBe('idle');
    fireEvent.pointerUp(document.body, contact(2));
    expect(p.sample()).toMatchObject({ pitchAxis: 1, throttleAxis: -1 });
    fireEvent.pointerDown(button('Surface'), contact(5));
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.pointerCancel(button('Surface'), contact(5));
    fireEvent.keyDown(window, { code: 'KeyC' });
    fireEvent.lostPointerCapture(dive, contact(3));
    expect(p.sample().throttleAxis).toBe(-1);
    fireEvent.keyUp(window, { code: 'KeyC' });
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.pointerCancel(window, contact(1));
    expect(p.sample().pitchAxis).toBe(0);
  });

  it('handles pointer loss, keyboard activation and switches without leaking into another pilot', async () => {
    using p = await pool();
    const down = button('Dive');
    fireEvent.keyDown(down, { code: 'Enter' });
    expect(p.sample().throttleAxis).toBe(-1);
    fireEvent.blur(down);
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.click(down, { detail: 0 });
    expect(p.sample().throttleAxis).toBe(-1);
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.pointerDown(down, contact(2));
    fireEvent.blur(window);
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.focus(window);
    fireEvent.pointerDown(down, contact(3));
    fireEvent(document, new Event('visibilitychange'));
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.pointerDown(down, contact(4));
    p.refresh({ muted: true });
    expect(p.sample().throttleAxis).toBe(0);
    p.refresh();
    fireEvent.pointerDown(button('Surface'), contact(5));
    p.refresh({ view: 2 });
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.pointerDown(button('Surface'), contact(6));
    p.changeActor();
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.pointerDown(button('Dive'), contact(7));
    p.refresh({ id: 'dive' });
    expect(button('Surface')).toBeTruthy();
    expect(p.sample().throttleAxis).toBe(0);
    fireEvent.pointerDown(button('Dive'), contact(8));
    expect(p.sample().throttleAxis).toBe(-1);
    p.refresh({ id: 'swing' });
    expect(screen.queryByRole('button', { name: 'Surface' })).toBeNull();
    expect(p.sample().throttleAxis).toBe(0);
    p.pause(true);
    expect(p.input.holdMovement('rise')).toBeUndefined();
    p.pause(false);
    p.setMode('walk');
    expect(p.input.holdMovement('dive')).toBeUndefined();
    p.setMode(undefined);
    expect(p.input.holdMovement('forward')).toBeUndefined();
  });
  it('preserves the forward contact at the waterline and never carries vertical input out', async () => {
    using p = await pool();
    p.setMode('walk');
    const stop = p.input.holdMovement('forward');
    p.setMode('swim');
    const up = p.input.holdMovement('rise');
    expect(p.sample()).toMatchObject({ pitchAxis: 1, throttleAxis: 1 });
    p.setMode('walk');
    expect(p.sample()).toMatchObject({ pitchAxis: 1, throttleAxis: 0 });
    p.setMode('swim');
    expect(p.sample()).toMatchObject({ pitchAxis: 1, throttleAxis: 0 });
    up?.();
    p.pause(true);
    expect(p.sample().pitchAxis).toBe(0);
    p.pause(false);
    expect(p.sample().pitchAxis).toBe(0);
    const current = p.input.holdMovement('forward');
    stop?.();
    expect(p.sample().pitchAxis).toBe(1);
    current?.();
    expect(p.sample().pitchAxis).toBe(0);
  });
});
