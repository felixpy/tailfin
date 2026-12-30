import { DirectionKeys, Keycap, SprintKey } from './Keycap';
import { useInputHints } from './use-input-source';
import { MoveCue } from './MoveCue';
import type { PadHint } from './input-feedback';

const padKeys: Partial<Record<string, PadHint>> = {
  LS: 'flight',
  RS: 'look',
  L3: 'sprint',
  LT: 'decrease',
  RT: 'increase',
  L2: 'decrease',
  R2: 'increase',
  'LS ↑': 'up',
  'LS ↓': 'down',
  'LS ↔': 'horizontal',
};

function Binding({ name }: { name: string }) {
  const { cap } = useInputHints();
  const control = padKeys[name];
  if (control)
    return (
      <Keycap keys="" pad={control}>
        {name}
      </Keycap>
    );
  switch (name) {
    case 'WASD':
      return <DirectionKeys layout="move" />;
    case 'W/S':
      return <DirectionKeys layout="vertical" />;
    case 'A/D':
      return <DirectionKeys layout="horizontal" />;
    case 'Q/E':
      return <DirectionKeys layout="yaw" />;
    case 'Shift':
      return <SprintKey />;
    case 'C':
      return (
        <Keycap keys="C" pad="decrease">
          {cap(name, 'decrease')}
        </Keycap>
      );
    case 'R':
      return (
        <Keycap keys="R" pad="increase">
          {cap(name, 'increase')}
        </Keycap>
      );
    default:
      return <Keycap keys={name}>{name}</Keycap>;
  }
}

export function HintText({ text, context }: { text: string; context?: 'play' | 'action' }) {
  const normalized = text
    .replace(/Left stick|左摇杆|左搖桿/g, 'LS ')
    .replace(/Right stick|右摇杆|右搖桿/g, 'RS ')
    .replace(/([WAQ]) *\/ *([SDE])/g, '$1/$2')
    .replace(/LS +([↑↓↔])/g, 'LS $1');
  if (!/\b(?:WASD|A\/D|W\/S|Q\/E|Shift|[WS]|LS)\b/.test(normalized))
    return context ? <span>{text}</span> : text;
  let parts = normalized.split(/ *· *|\u3000+| {3,}(?=A\/D)/);
  if (context) {
    const move = parts.find((part) => /^(WASD|LS) +(?![ ↑↓↔])/.test(part));
    if (move) {
      parts = parts.filter(
        (part) => part !== move && !/^(?:Shift |RS |L3 |Drag |拖动|拖曳)/.test(part),
      );
      if (!parts.length) {
        if (context === 'action') return null;
        return <MoveCue>{move.replace(/^(WASD|LS) +/, '')}</MoveCue>;
      }
    }
  }
  return (
    <span className="tf-instructions">
      {parts.map((part) => {
        const shortcut = part.match(
          /^(?:WASD|A\/D|W\/S|Q\/E|Shift|[WSCR]|LS(?: [↑↓↔])?|RS|L3|[LR][2T]) +/,
        )?.[0];
        return shortcut ? (
          <span key={part}>
            <Binding name={shortcut.trim()} />
            {part.slice(shortcut.length)}
          </span>
        ) : (
          <span key={part}>{part}</span>
        );
      })}
    </span>
  );
}

export function ControlNote({ text }: { text: string }) {
  return (
    <p className="tf-note">
      <HintText text={text} />
    </p>
  );
}
