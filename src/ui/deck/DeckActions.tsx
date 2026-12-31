import type { ReactNode } from 'react';
import { Button } from '@ui-sdk/react/button';
import { Keycap, usePress } from '../Keycap';
import { useInputHints } from '../use-input-source';
import type { Binding } from './DeckKeys';
import './actions.css';

interface Props {
  target?: string | undefined;
  prompt?: ReactNode;
  hints?: ReactNode;
  children?: ReactNode;
}

export function DeckActions({ target, prompt, hints, children }: Props) {
  const { gamepad: onPad } = useInputHints();
  return (
    <div className="tf-deck-actions" data-pad={onPad || undefined}>
      {prompt && (
        <div
          key={target}
          className="tf-deck-prompt"
          data-visible={!!target || undefined}
          aria-live={target ? 'polite' : 'off'}
        >
          {prompt}
        </div>
      )}
      {hints && <output className="tf-deck-guide">{hints}</output>}
      {children && <div className="tf-deck-tools">{children}</div>}
    </div>
  );
}

export function DeckTool({
  label,
  binding,
  go,
}: {
  label: string;
  binding: Binding;
  go: () => void;
}) {
  const pressed = usePress(binding.shortcut, binding.control);
  return (
    <Button
      data-down={pressed || undefined}
      type="button"
      aria-label={label}
      title={label + ' (' + binding.cap + ')'}
      aria-keyshortcuts={binding.shortcut}
      onClick={(event) => {
        if (event.detail) event.currentTarget.blur();
        go();
      }}
    >
      <Keycap keys={binding.shortcut} pad={binding.control} hidden>
        {binding.cap}
      </Keycap>
      {label}
    </Button>
  );
}
