import { DisposableBag } from '@engine/core/disposable';
import { LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { expect, it, onTestFinished } from 'vitest';
import { suites } from '@/plugins/builtin/skypark/sky-gate-resort-maps';

it('integrates the four visible pane areas before quantizing the distant room light', () => {
  const bag = new DisposableBag();
  onTestFinished(() => bag.dispose());
  const { near, far } = suites({ bag });
  expect(far.minFilter).toBe(LinearMipmapLinearFilter);
  expect(far.generateMipmaps).toBe(true);
  expect(far.wrapS).toBe(RepeatWrapping);
  expect(far.wrapT).toBe(RepeatWrapping);
  expect(far.image.width * 2).toBe(near.image.width);
  expect(far.image.height * 2).toBe(near.image.height);
  const pane = new Uint8Array(near.image.data!.buffer);
  const light = new Uint8Array(far.image.data!.buffer);
  const stride = near.image.width * 4;
  let error = 0,
    leak = 0,
    closed = 0;
  for (let y = 0; y < far.image.height; y++) {
    for (let x = 0; x < far.image.width; x++) {
      const i = 2 * y * stride + 8 * x + 3;
      const j = (y * far.image.width + x) * 4;
      const area = (pane[i]! + pane[i + 4]! + pane[i + stride]! + pane[i + stride + 4]!) / 4;
      error = Math.max(error, Math.abs(light[j + 3]! - area));
      if (area === 0) {
        closed++;
        leak += light[j]! + light[j + 1]! + light[j + 2]!;
      }
    }
  }
  expect(error).toBeLessThanOrEqual(0.5);
  expect(closed).toBeGreaterThan(0);
  expect(leak).toBe(0);
});
