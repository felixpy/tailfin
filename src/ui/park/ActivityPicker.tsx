import { useInputHints } from '@/ui/use-input-source';
import { useLayoutEffect } from 'react';
import { Button } from '@ui-sdk/react/button';
import { ArrowLeft, Gamepad2 } from 'lucide-react';
import { useUi } from '@/i18n/LanguageProvider';
import type { AircraftActionStatus } from '@/gameplay/aircraft-action';
import type { FlightRuntime } from '@/contracts';
import { usePausedDialog } from '../use-paused-dialog';
import { ExperienceHub } from './ExperienceHub';

interface PickerProps {
  handle: FlightRuntime;
  aircraft: string;
  status: AircraftActionStatus;
  close: () => void;
  back: (() => void) | undefined;
}

export function ActivityPicker({ handle, aircraft, status, close, back }: PickerProps) {
  const { t } = useUi();
  const { cap } = useInputHints();
  const dismiss = back ?? close;
  const { modal } = usePausedDialog();
  useLayoutEffect(() => {
    const dialog = modal.current;
    const selected =
      dialog?.querySelector<HTMLElement>('.tf-park-list [role="radio"][aria-checked="true"]') ??
      dialog?.querySelector<HTMLElement>('.tf-park-actions button[type="submit"]');
    selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [modal]);

  return (
    <dialog
      className="tf-ui tf-picker"
      ref={modal}
      aria-label={t('tabs.park')}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <header className="tf-picker-top">
        <Button
          aria-keyshortcuts="B Escape"
          aria-label={t(back ? 'park.pauseBack' : 'menu.return')}
          onClick={dismiss}
        >
          <ArrowLeft size={19} />
          <kbd aria-hidden="true">{cap('B', 'flaps')}</kbd>
        </Button>
        <div>
          <Gamepad2 size={21} />
          {t('tabs.park')}
        </div>
        <span>{aircraft}</span>
      </header>
      <ExperienceHub
        key={aircraft}
        status={status}
        onStart={(id) => {
          if (handle.startExperience?.(id)) close();
        }}
        onResume={close}
        onBack={dismiss}
        onLeave={() => {
          handle.endExperience?.();
          close();
        }}
      />
    </dialog>
  );
}
