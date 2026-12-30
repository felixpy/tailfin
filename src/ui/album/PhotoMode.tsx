import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { Aperture, Camera, EyeOff, RotateCcw } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { APP_KEYS, keycap } from '@/config/flight-controls';
import type { PhotoSession } from '@/capture/activity-camera';
import { useUi } from '@/i18n/LanguageProvider';
import { photoCopy } from '@/i18n/photo';
import { Keycap, MouseKey } from '../Keycap';
import { useCoarsePointer, useInputHints } from '../use-input-source';
import { FlightToast, type FlightNotice } from '../FlightToast';
import { usePausedDialog } from '../use-paused-dialog';
import { usePhotoControls } from './use-photo-controls';
import './photo-mode.css';

const shutter = keycap(APP_KEYS.photograph);

export function PhotoButton({ active, take }: { active: boolean; take: () => void }) {
  const { cap, gamepad } = useInputHints();
  const coarse = useCoarsePointer();
  const showKey = gamepad || !coarse;
  const { locale, t } = useUi();
  const shutterKey = cap(shutter, 'photograph');
  const shutterText = active ? photoCopy(locale)('mode') : t('album.take');
  return (
    <Button
      title={showKey ? shutterText + ' (' + shutterKey + ')' : shutterText}
      aria-label={shutterText}
      aria-keyshortcuts={shutter}
      onClick={take}
    >
      <Camera size={18} />
      {showKey && (
        <Keycap keys={APP_KEYS.photograph} pad="photograph" hidden>
          {shutterKey}
        </Keycap>
      )}
    </Button>
  );
}
export function PhotoMode({
  session,
  take,
  close,
  notice,
}: {
  session: PhotoSession;
  take: () => void;
  close: () => void;
  notice: FlightNotice | null;
}) {
  const { locale, t } = useUi();
  const text = photoCopy(locale);
  const { cap, gamepad } = useInputHints();
  const { modal } = usePausedDialog();
  const [previousNotice] = useState(notice);
  useLayoutEffect(() => modal.current?.focus({ preventScroll: true }), [modal]);
  const [hidden, setHidden] = useState(false);
  const [angle, setAngle] = useState(Math.round(session.fov));
  const pointer = useRef<
    { id: number; x: number; y: number; pan: boolean; moved: boolean } | undefined
  >(undefined);
  const update = () => setAngle(Math.round(session.fov));
  const toggle = () => setHidden((v) => !v);
  usePhotoControls(session, take, close, toggle, update);

  function start(event: PointerEvent<HTMLDialogElement>) {
    if (event.target instanceof Element && event.target.closest('button')) return;
    if (event.button !== 0 && event.button !== 2) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointer.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      pan: event.button === 2 || event.shiftKey,
      moved: false,
    };
  }
  function move(event: PointerEvent<HTMLDialogElement>) {
    const p = pointer.current;
    if (!p || p.id !== event.pointerId) return;
    const scale = ((Math.PI / 180) * session.fov) / Math.max(300, event.currentTarget.clientHeight);
    const dx = (event.clientX - p.x) * scale;
    const dy = (event.clientY - p.y) * scale;
    if (p.pan) session.move(0, 0, 0, -dx, -dy);
    else session.move(-dx, -dy);
    p.moved ||= !!dx || !!dy;
    p.x = event.clientX;
    p.y = event.clientY;
  }
  function zoom(change: number) {
    session.move(0, 0, change);
    update();
  }
  return (
    <div className="tf-ui">
      <dialog
        className="tf-photo-mode"
        ref={modal}
        aria-label={text('mode')}
        data-clean={hidden || undefined}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={(e) => {
          if (pointer.current?.id !== e.pointerId) return;
          if (hidden && !pointer.current.moved) setHidden(false);
          pointer.current = undefined;
        }}
        onLostPointerCapture={() => {
          pointer.current = undefined;
        }}
        onWheel={(e) =>
          zoom(Math.max(-0.3, Math.min(0.3, -e.deltaY * (e.deltaMode === 1 ? 0.06 : 0.00185))))
        }
        onContextMenu={(e) => e.preventDefault()}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        {!hidden && (
          <>
            <header>
              <strong>
                <Aperture size={24} />
                {text('mode')}
              </strong>
              <Button
                aria-keyshortcuts={keycap(APP_KEYS.reset)}
                onClick={() => {
                  session.reset();
                  update();
                }}
              >
                <Keycap keys={APP_KEYS.reset} pad="views">
                  {cap(keycap(APP_KEYS.reset), 'views')}
                </Keycap>
                <RotateCcw size={17} />
                {text('reset')}
              </Button>
              <Button onClick={toggle} aria-keyshortcuts={keycap(APP_KEYS.interface)}>
                <Keycap keys={APP_KEYS.interface} pad="perspective">
                  {cap(keycap(APP_KEYS.interface), 'perspective')}
                </Keycap>
                <EyeOff size={17} />
                {text('hide')}
              </Button>
            </header>
            <footer>
              <div className="tf-photometry">
                <span>
                  {gamepad ? (
                    <Keycap keys="" pad="look">
                      {cap('', 'look')}
                    </Keycap>
                  ) : (
                    <MouseKey
                      button="LMB"
                      keys="ArrowLeft ArrowRight ArrowDown ArrowUp"
                      label={text('drag')}
                    />
                  )}
                  {text(session.orbit ? 'orbit' : 'rotate')}
                </span>
                <span>
                  {gamepad ? (
                    <Keycap keys="" pad="flight">
                      {cap('', 'flight')}
                    </Keycap>
                  ) : (
                    <MouseKey button="RMB" keys="W A S D" label={text('pan')} />
                  )}
                  {text('frame')}
                </span>
                <span className="tf-photo-lens">
                  <Button onClick={() => zoom(-0.12)} aria-label={text('zoom') + ' −'}>
                    <Keycap keys="Minus NumpadSubtract" pad="decrease">
                      {cap('−', 'decrease')}
                    </Keycap>
                  </Button>
                  <Button onClick={() => zoom(0.12)} aria-label={text('zoom') + ' +'}>
                    <Keycap keys="Equal NumpadAdd" pad="increase">
                      {cap('+', 'increase')}
                    </Keycap>
                  </Button>
                  {text('zoom')}
                  <output>{angle}°</output>
                </span>
              </div>
              <div>
                <Button onClick={take} aria-keyshortcuts={shutter} className="tf-photo-shutter">
                  <Keycap keys={APP_KEYS.photograph} pad="photograph">
                    {cap(shutter, 'photograph')}
                  </Keycap>
                  <Camera size={20} />
                  {t('album.take')}
                </Button>
                <Button onClick={close} aria-keyshortcuts="Escape">
                  <Keycap keys="Escape" pad="flaps">
                    {cap('Esc', 'flaps')}
                  </Keycap>
                  {text('resume')}
                </Button>
              </div>
            </footer>
          </>
        )}
        {notice !== previousNotice && (notice?.type === 'photo' || notice?.type === 'camera') && (
          <FlightToast event={notice} />
        )}
      </dialog>
    </div>
  );
}
