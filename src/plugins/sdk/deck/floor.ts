import { span, lobby, type Footprint } from './plan';
import { walker } from './stride';

export function board(orbital: boolean, furniture: Footprint[]) {
  const rear = orbital ? 2.338 : 2.65;
  const front = orbital ? -3.178 : -2.802;
  const side = orbital ? 2.138 : 3.231;
  const jamb = orbital ? 0.74 : 0.736;
  const edges = [
    ...furniture,
    span(-5, front - 1, 5, front),
    span(-5, front, -side, rear),
    span(side, front, 5, rear),
    span(-5, rear, -jamb, 3.98),
    span(jamb, rear, 5, 3.98),
    ...lobby,
  ];
  return { edges, ...walker(edges) };
}
export type Board = ReturnType<typeof board>;
