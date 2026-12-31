// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { TouchFlightAxes } from '@/contracts';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';
import { activityInput } from '@/platform/activity-input';
import { MobileControls } from '@/ui/MobileControls';

afterEach(cleanup);

async function controls() {
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  const axes: TouchFlightAxes = {};
  const { unmount } = render(
    <LanguageProvider session={session}>
      <MobileControls setAxes={(update) => Object.assign(axes, update)} />
    </LanguageProvider>,
  );
  const stick = screen.getByRole('group', { name: /Roll left/ });
  const slider = screen.getByRole('slider', { name: 'Throttle' });
  const rail = slider.closest('.tf-throttle')!;
  for (const element of [stick, rail]) {
    element.setPointerCapture = vi.fn<Element['setPointerCapture']>();
    element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  }
  return { stick, slider, rail, axes, unmount };
}

const finger = (pointerId: number, clientX = 50, clientY = 50) => ({
  pointerId,
  pointerType: 'touch',
  isPrimary: pointerId === 1,
  button: 0,
  clientX,
  clientY,
});

it.each([true, false])('supports both thumbs independently, stick first = %s', async (first) => {
  const { stick, slider, axes } = await controls();
  const left = finger(first ? 1 : 2, 82, 82);
  const right = finger(first ? 2 : 1, 50, 18);
  if (first) fireEvent.pointerDown(stick, left);
  fireEvent.pointerDown(slider, right);
  if (!first) fireEvent.pointerDown(stick, left);
  expect(axes.rollAxis).toBeCloseTo(Math.SQRT1_2);
  expect(axes.pitchAxis).toBeCloseTo(Math.SQRT1_2);
  expect(axes.throttleAxis).toBe(1);
  fireEvent.pointerDown(stick, finger(3));
  fireEvent.pointerUp(stick, finger(3));
  expect(axes.rollAxis).toBeCloseTo(Math.SQRT1_2);
  fireEvent.pointerMove(stick, finger(left.pointerId, 50, 20));
  expect(axes.pitchAxis).toBeLessThan(0);
  fireEvent.pointerUp(slider, right);
  expect((slider as HTMLInputElement).value).toBe('0');
  expect(axes.throttleAxis).toBe(0);
  expect(axes.pitchAxis).toBeLessThan(0);
  fireEvent.pointerCancel(stick, left);
  expect(axes).toEqual({ rollAxis: 0, pitchAxis: 0, throttleAxis: 0 });
});

it('centers on lost capture, interruption and unmount and ignores an old drag', async () => {
  const { stick, slider, axes, unmount } = await controls();
  const left = finger(1, 100);
  const right = finger(2, 50, 90);
  const neutral = { rollAxis: 0, pitchAxis: 0, throttleAxis: 0 };
  fireEvent.pointerDown(stick, left);
  fireEvent.pointerDown(slider, right);
  fireEvent.lostPointerCapture(stick, left);
  expect(axes).toEqual({ ...neutral, throttleAxis: -1 });
  for (const event of ['blur', 'pagehide', 'visibilitychange', activityInput.release]) {
    fireEvent.pointerDown(stick, left);
    fireEvent.pointerDown(slider, right);
    fireEvent(event === 'visibilitychange' ? document : window, new Event(event));
    fireEvent.pointerMove(stick, left);
    expect(axes).toEqual(neutral);
  }
  fireEvent.pointerDown(stick, left);
  fireEvent.pointerDown(slider, right);
  unmount();
  expect(axes).toEqual(neutral);
});
