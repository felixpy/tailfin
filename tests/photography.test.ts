import { describe, expect, it, vi } from 'vitest';
import { createFlightCapture, createFlightShutter } from '@/capture/flight-shutter';
import { cropFrame, placePhoto } from '@/capture/photo-layout';
import type { Photo } from '@/capture/flight-album';

describe('Flight photography', () => {
  it('copies one flash before presentation and does not render a second frame', async () => {
    const frame = new Blob(['frame'], { type: 'image/png' });
    const toBlob = vi.fn<HTMLCanvasElement['toBlob']>((cb: BlobCallback) => cb(frame));
    const draw = vi.fn<() => void>();
    let disposed = false;
    const shutter = createFlightShutter(
      { toBlob } as unknown as HTMLCanvasElement,
      draw,
      () => disposed,
    );
    let saved: Promise<Blob> | undefined;
    const trigger = vi.fn<() => void>(() => {
      saved = shutter.capturePhoto();
    });
    const cancel = shutter.onLightningFrame(trigger);
    shutter.present(0.09);
    expect(trigger).not.toHaveBeenCalled();
    shutter.present(0.61);
    shutter.present(1);
    shutter.present(0.49);
    expect(trigger).toHaveBeenCalledTimes(1);
    await expect(saved).resolves.toBe(frame);
    expect(draw).not.toHaveBeenCalled();
    expect(toBlob).toHaveBeenCalledTimes(1);
    const stop = shutter.onLightningFrame(trigger);
    cancel();
    stop();
    shutter.present(0.99);
    expect(trigger).toHaveBeenCalledTimes(1);
    await expect(saved).resolves.toBe(frame);
    expect(await shutter.capturePhoto()).toBe(frame);
    expect(draw).toHaveBeenCalledTimes(1);
    disposed = true;
    await expect(shutter.capturePhoto()).rejects.toThrow('Flight closed');
  });
  it('swaps assigned frames and replaces a single frame without touching the source photos', () => {
    const originals = ['clouds', 'ocean', 'mountains', 'dawn', 'city'].map(
      (id) => ({ id }) as Photo,
    );
    const first = originals.slice(0, 4);
    const swapped = placePhoto(first, 0, originals[2]!);
    const output = placePhoto(swapped, 3, originals[4]!);
    expect(first.map((p) => p.id)).toEqual(['clouds', 'ocean', 'mountains', 'dawn']);
    expect(output.map((p) => p.id)).toEqual(['mountains', 'ocean', 'clouds', 'city']);
    expect(placePhoto(output, 1, output[1]!)).toEqual(output);
  });
  it('fits portrait, wide, and exact 4K sources without stretching', () => {
    expect(cropFrame(3840, 2160)).toEqual({ x: 0, y: 0, width: 3840, height: 2160 });
    expect(cropFrame(2400, 1080)).toEqual({ x: 240, y: 0, width: 1920, height: 1080 });
    expect(cropFrame(1440, 2160)).toEqual({ x: 0, y: 675, width: 1440, height: 810 });
  });
});

function flightRecording(orbit?: Parameters<typeof createFlightCapture>[3]) {
  const proof = {
    dem: 5,
    imagery: 10,
    detailZoom: 16,
    detailMeters: 6790,
    atlasVersion: '1.1/1.1/2.3',
    surface: 9,
    buildings: 13,
    lights: 0,
  };
  const prepareCapture = vi.fn<Parameters<typeof createFlightCapture>[0]['prepareCapture']>(
    async () => ({ ...proof }),
  );
  const release = vi.fn<() => void>();
  const draw = vi.fn<() => void>();
  const submit = vi.fn<() => Promise<void>>(async () => {});
  const api = createFlightCapture(
    { readyPromise: Promise.resolve(), prepareCapture, endCaptureTake: release },
    { backend: { device: { queue: { onSubmittedWorkDone: submit } } } } as unknown as Parameters<
      typeof createFlightCapture
    >[1],
    draw,
    orbit,
  );
  return { api, proof, prepareCapture, release, draw, submit };
}

describe('Fixed-step flight recording', () => {
  it('locks the local globe without requesting aerial imagery and refuses a mid-take mode change', async () => {
    const globe = {
      source: 'orbit' as const,
      imagery: 3,
      atlasVersion: 'earth-orbit-v1',
      dem: 0,
      surface: 0,
      lights: 0,
      buildings: 0,
      detailZoom: 0,
      detailMeters: 0,
    };
    let inOrbit = true;
    const { api, prepareCapture, draw } = flightRecording(() =>
      inOrbit ? Promise.resolve(globe) : undefined,
    );
    expect(await api.beginCaptureTake(50_000)).toEqual(globe);
    expect(await api.prepareCaptureFrame()).toEqual(globe);
    expect(prepareCapture).not.toHaveBeenCalled();
    inOrbit = false;
    await expect(api.prepareCaptureFrame()).rejects.toThrow('Map changed');
    expect(draw).toHaveBeenCalledTimes(2);
    api.endCaptureTake();
    await api.prepareCaptureFrame();
    expect(prepareCapture).toHaveBeenCalledTimes(2);
  });

  it('waits for the GPU at a cut and keeps one map for subsequent frames', async () => {
    const { api, proof, prepareCapture, draw, submit, release } = flightRecording();
    await expect(api.beginCaptureTake(NaN)).rejects.toThrow('Missing map span');
    const start = api.beginCaptureTake(6790);
    await expect(api.prepareCaptureFrame()).rejects.toThrow('already in progress');
    expect(await start).toEqual(proof);
    expect(prepareCapture).toHaveBeenCalledWith(6790);
    expect(draw).toHaveBeenCalledBefore(submit);
    await expect(api.beginCaptureTake(1500)).rejects.toThrow('already in progress');
    expect(release).not.toHaveBeenCalled();
    expect(await api.prepareCaptureFrame()).toEqual(proof);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(submit).toHaveBeenCalledTimes(1);
    api.endCaptureTake();
    expect(release).toHaveBeenCalledTimes(1);
    await api.beginCaptureTake(1510);
    expect(prepareCapture).toHaveBeenLastCalledWith(1510);
  });

  it('cancels preparation before drawing and releases a failed submission for retry', async () => {
    const { api, draw, submit, release, prepareCapture } = flightRecording();
    const start = api.beginCaptureTake(6790);
    api.endCaptureTake();
    await expect(start).rejects.toThrow('cancelled');
    expect(prepareCapture).not.toHaveBeenCalled();
    expect(draw).not.toHaveBeenCalled();
    submit.mockRejectedValueOnce(new Error('Device lost'));
    await expect(api.beginCaptureTake(6790)).rejects.toThrow('Device lost');
    expect(release).toHaveBeenCalledTimes(2);
    await api.beginCaptureTake(6790);
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('rejects late changes to terrain, lighting or buildings before drawing', async () => {
    const { api, proof, prepareCapture, draw } = flightRecording();
    await api.beginCaptureTake(6790);
    for (const change of [
      { imagery: 9 },
      { atlasVersion: '1.1/1.1/2.4' },
      { lights: 2 },
      { buildings: 12 },
    ]) {
      prepareCapture.mockResolvedValueOnce({ ...proof, ...change });
      await expect(api.prepareCaptureFrame()).rejects.toThrow('Map changed');
    }
    expect(draw).toHaveBeenCalledTimes(1);
  });
});
