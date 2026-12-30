import { deckCopy } from '@/i18n/deck';
import { useUi } from '@/i18n/LanguageProvider';
import { DirectionKeys, SprintKey } from '../Keycap';
import { useInputHints } from '../use-input-source';

export function WalkHints({ jump = false }: { jump?: boolean }) {
  const { locale } = useUi();
  const { gamepad } = useInputHints();
  const text = deckCopy(locale);
  return (
    <>
      {gamepad ? (
        <span>
          <DirectionKeys layout="move" />
          {text('move')}
        </span>
      ) : (
        <>
          <span>
            <DirectionKeys layout="vertical" />
            {text('foreAft')}
          </span>
          <span>
            <DirectionKeys layout="horizontal" />
            {text('strafe')}
          </span>
        </>
      )}
      <span>
        <SprintKey />
        {text(jump ? 'sprint' : 'run')}
      </span>
    </>
  );
}
