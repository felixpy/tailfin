import type { CSSProperties } from 'react';
import type { Hit } from '@/gameplay/challenges/rhythm';

type ScaleProps = {
  ratio: number;
  hit?: Hit | undefined;
  index: number;
  start?: number | undefined;
  end?: number | undefined;
};

export function BeatScale({ ratio, hit, index, start, end }: ScaleProps) {
  const left = Math.max(-5.2, start ?? 0);
  return (
    <div
      aria-hidden="true"
      className="tf-beat-scale"
      style={{ '--perfect': ratio } as CSSProperties}
    >
      <div className="tf-beat-window" />
      <div className="tf-beat-gold" />
      {hit && <i key={index} data-grade={hit} className="tf-beat-strike" />}
      {start !== undefined && end !== undefined && end > left && (
        <div
          className="tf-beat-hold"
          style={{ left: `calc(50% + ${left}em)`, width: `${end - left}em` }}
        />
      )}
    </div>
  );
}
