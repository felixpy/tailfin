import type { AircraftActionStatus } from '@/gameplay/aircraft-action';

export function bridgeControls(status?: AircraftActionStatus | null) {
  if (!status?.following || status.activeExperience !== 'bridge') return;
  const monitor = status.phase === 'monitor';
  const { views = [], activeView, prompt } = status;
  const selected = views.findIndex((view) => view.id === activeView);
  return {
    monitor,
    action: prompt && !prompt.passive ? prompt.label : undefined,
    channels: monitor && selected >= 0 && views.length > 1 ? { selected, views } : undefined,
  };
}

export type BridgeControls = NonNullable<ReturnType<typeof bridgeControls>>;
