import { glass, type Point, type Shell, type Stock } from './shell-parts';
import {
  header,
  shoe,
  servicePanel,
  postTrim,
  graphite,
  pane,
  land,
  section,
  ivory,
  apricot,
  back,
  front,
  left,
  right,
  roof,
  sill,
  head,
  jambs,
  type Jamb,
} from './orbit-ports-trim';

type Rim = readonly [Point, Point, Point, Point];

function loop(a: Jamb, c: Jamb, z: number, offset: number): Rim {
  const low = sill - offset;
  const high = head + offset;
  const lower = (y: number) => a.x(y) + a.half - offset;
  const upper = (y: number) => c.x(y) - c.half + offset;
  return [
    [lower(low), low, z],
    [upper(low), low, z],
    [upper(high), high, z],
    [lower(high), high, z],
  ];
}

function viewport(b: Shell, a: Jamb, c: Jamb) {
  b.face(glass, loop(a, c, pane, 0));
  let prior = loop(a, c, back, land);
  for (let k = 1; k < section.length; k++) {
    const [z, offset] = section[k]!;
    const next = loop(a, c, z, offset);
    const finish = section[k - 1]![2];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      b.face(finish, [prior[i]!, next[i]!, next[j]!, prior[j]!], 1, -z, prior[i]![1]);
    }
    prior = next;
  }
}

function bulkhead(b: Shell, z: number) {
  const low = sill - land;
  const high = head + land;
  const close = (
    stock: Stock,
    y0: number,
    y1: number,
    x0: (y: number) => number,
    x1: (y: number) => number,
  ) => {
    const a: Point = [x0(y0), y0, z],
      c: Point = [x1(y0), y0, z],
      d: Point = [x1(y1), y1, z],
      e: Point = [x0(y1), y1, z];
    b.face(stock, z === front ? [a, c, d, e] : [c, a, e, d]);
  };
  close(
    graphite,
    0,
    low,
    () => left,
    () => right,
  );
  close(
    graphite,
    high,
    roof,
    () => left,
    () => right,
  );
  for (const [i, j] of jambs.entries()) {
    const a = (y: number) => (i === 0 ? left : j.x(y) - j.half + land);
    const c = (y: number) => (i === jambs.length - 1 ? right : j.x(y) + j.half - land);
    close(j.half ? ivory : apricot, low, high, a, c);
  }
}

function endCaps(b: Shell) {
  for (const x of [left, right]) {
    const a: Point = [x, 0, back],
      c: Point = [x, 0, front],
      d: Point = [x, roof, front],
      e: Point = [x, roof, back];
    b.face(graphite, x === left ? [a, c, d, e] : [c, a, e, d]);
  }
  for (const y of [0, roof]) {
    const a: Point = [left, y, back],
      c: Point = [right, y, back],
      d: Point = [right, y, front],
      e: Point = [left, y, front];
    b.face(graphite, y === 0 ? [a, c, d, e] : [c, a, e, d]);
  }
}

export function orbitPorts(b: Shell): void {
  for (let i = 1; i < jambs.length; i++) viewport(b, jambs[i - 1]!, jambs[i]!);
  bulkhead(b, back);
  bulkhead(b, front);
  endCaps(b);
  header(b);
  shoe(b);
  for (const [i, j] of jambs.entries()) {
    postTrim(b, j);
    if (j.half) servicePanel(b, j, i);
  }
}
