// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { WebGPUInitializationError } from '@engine/three/webgpu-error';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { createLanguageSession } from '@/i18n/session';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'gpu');
  Reflect.deleteProperty(navigator, 'clipboard');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Flight({ error }: { error: Error | undefined }) {
  if (error) throw error;
  return <div>Flying</div>;
}

async function start({
  desktop = true,
  gpu = false,
  error,
}: { desktop?: boolean; gpu?: boolean; error?: Error } = {}) {
  if (desktop) vi.stubGlobal('__TAILFIN_DESKTOP__', { version: '0.1.0', platform: 'darwin-arm64' });
  if (gpu) Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true });
  const session = await createLanguageSession({ saved: 'en', languages: ['en'], save: () => true });
  render(
    <LanguageProvider session={session}>
      <App>
        <Flight error={error} />
      </App>
    </LanguageProvider>,
    { onCaughtError: () => {} },
  );
}

describe('browser recovery', () => {
  it('offers a local link on desktop when WebGPU is unavailable', async () => {
    const writeText = vi.fn<Clipboard['writeText']>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await start();
    expect(screen.queryByText('Flying')).toBeNull();
    expect(screen.getByRole('heading').textContent).toBe('This flight requires WebGPU');
    expect(screen.getByRole('link', { name: 'Reload flight' }).getAttribute('href')).toBe(
      location.href,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy game link' }));
    await screen.findByRole('button', { name: 'Copied' });
    expect(writeText).toHaveBeenCalledExactlyOnceWith(location.href);
  });

  it('shows a selectable address when adapter setup and clipboard access fail', async () => {
    await start({ gpu: true, error: new WebGPUInitializationError('No adapter') });
    expect(screen.getByRole('heading').textContent).toBe('WebGPU couldn’t start');
    fireEvent.click(screen.getByRole('button', { name: 'Copy game link' }));
    const input = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Copy game link' });
    expect(input.readOnly).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe(location.href);
  });

  it('keeps general failures separate from GPU startup failures', async () => {
    await start({ gpu: true, error: new Error('Failed to load scene') });
    expect(screen.getByRole('heading').textContent).toBe('The flight was interrupted');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps secure-context guidance for unbundled builds', async () => {
    await start({ desktop: false });
    expect(screen.getByText(/HTTPS or localhost/)).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('allows any browser with a GPU to enter the flight', async () => {
    await start({ gpu: true });
    expect(screen.getByText('Flying')).toBeDefined();
  });
});
