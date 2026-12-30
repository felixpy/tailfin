import {
  frames,
  headRail,
  jamb as window,
  left,
  roofAt,
  roofPanes,
  toe,
  glassPosts,
} from './vault-plan';
import { archRib, gunmetal, roofBar, rib, soffitBoards, spar, span } from './vault-rebates';
import { clubStrips } from './club-lanterns';
import { chartTable, arcade, archTop, hallEnd, hallWidth } from './gallery-plan';
import {
  bronze,
  gasket,
  glass,
  heart,
  joint,
  reveal,
  satin,
  type Point,
  type Stock,
  type Shell,
} from './shell-parts';

const lining: Stock = ['wood', 0x965c39, 0.491, 0];
const centre = hallEnd + span / 2;
const transomFace = 9.995;

function sill(b: Shell) {
  const cap = 0.24;
  const mid = (window + left) / 2;
  const width = window - left;
  b.block(joint, [left, 0.117, centre], [0.28, 0.234, span]);
  b.block(gasket, [left, cap, centre], [0.055, 0.051, span]);
  b.block(reveal, [left + 0.083, cap - 0.024, centre], [0.126, 0.047, span], 0.006);
  b.block(spar, [left + 0.1, cap - 0.009, centre], [0.118, 0.02, span], 0.004);
  b.block(heart, [left + 0.144, 0.133, centre], [0.008, 0.137, span]);
  b.block(bronze, [left + 0.148, 0.063, centre], [0.014, 0.018, span], 0.003);
  b.block(satin, [left + 0.155, 0.201, centre], [0.008, 0.011, span], 0.002);
  b.block(joint, [mid, 0.114, hallEnd], [width, 0.228, 0.244]);
  b.block(gasket, [mid, cap, hallEnd], [width, 0.049, 0.052]);
  b.block(bronze, [mid, cap - 0.017, hallEnd + 0.079], [width, 0.035, 0.116], 0.005);
  b.block(heart, [mid, 0.131, hallEnd + 0.122], [width, 0.138, 0.009]);
  b.block(satin, [mid, 0.056, hallEnd + 0.124], [width, 0.019, 0.017], 0.003);
  for (let i = 0; i <= frames; i++) {
    const z = hallEnd + (i * span) / frames;
    b.block(reveal, [left + 0.15, 0.136, z], [0.028, 0.21, 0.212], 0.005);
    b.block(gunmetal, [left + 0.117, 0.271, z], [0.142, 0.075, 0.163], 0.007);
    b.block(spar, [left + 0.13, 0.243, z], [0.137, 0.019, 0.183], 0.004);
    b.rod(bronze, [left + 0.164, 0.153, z], [left + 0.17, 0.153, z], 0.016, 12);
  }
}

function mullion(b: Shell, x: number) {
  const rake = Math.hypot(1, (roofAt(x + 0.024) - roofAt(x - 0.024)) / 0.048);
  const ribHeight = (u: number, h: number) => roofAt(x + u) - h * rake;
  const piece = (
    m: Stock,
    width: number,
    back: number,
    front: number,
    top: number,
    drop?: number,
  ) => {
    const end = (u: number, z: number, upper: boolean): Point => [
      x + u,
      upper ? ribHeight(u, top) : drop ? ribHeight(u, drop) : 0.241,
      hallEnd + z,
    ];
    const w = width / 2;
    const edge = (u: number, z: number, v: number, t: number) =>
      b.face(
        m,
        [end(u, z, false), end(v, t, false), end(v, t, true), end(u, z, true)],
        1,
        x + u,
        z,
      );
    edge(-w, front, w, front);
    edge(w, front, w, back);
    edge(w, back, -w, back);
    edge(-w, back, -w, front);
    b.face(m, [end(-w, front, true), end(w, front, true), end(w, back, true), end(-w, back, true)]);
    if (drop)
      b.face(m, [
        end(-w, back, false),
        end(w, back, false),
        end(w, front, false),
        end(-w, front, false),
      ]);
  };
  piece(gasket, 0.104, -0.048, 0.029, 0.066);
  piece(gunmetal, 0.082, 0.025, 0.113, 0.088);
  piece(reveal, 0.072, 0.109, 0.122, 0.108);
  piece(spar, 0.023, 0.121, 0.128, 0.125);
  piece(gunmetal, 0.112, 0.023, 0.134, 0.065, 0.212);
  piece(bronze, 0.119, 0.031, 0.142, 0.194, 0.218);
  const y = ribHeight(0, 0.129);
  b.rod(satin, [x, y, hallEnd + 0.134], [x, y, hallEnd + 0.139], 0.013, 12);
  b.block(gunmetal, [x, 0.273, hallEnd + 0.057], [0.134, 0.092, 0.172], 0.006);
  b.block(spar, [x, 0.249, hallEnd + 0.062], [0.15, 0.021, 0.177], 0.004);
}

function glazingBars(b: Shell) {
  sill(b);
  for (const x of headRail) if (x !== window) mullion(b, x);
  for (const first of [glassPosts[0], glassPosts[1]]) {
    const y = roofAt(first);
    b.block(gasket, [(window + first) / 2, y, hallEnd], [window - first, 0.082, 0.057]);
    for (let i = headRail.indexOf(first); i < headRail.length - 1; i++) {
      const start = headRail[i]! + 0.04,
        end = headRail[i + 1]! - 0.04;
      const mid = (start + end) / 2,
        len = end - start;
      b.block(gunmetal, [mid, y, hallEnd + 0.033], [len, 0.071, 0.112], 0.005);
      b.block(spar, [mid, y - 0.008, hallEnd + 0.091], [len, 0.026, 0.009], 0.002);
      for (const side of [-1, 1]) {
        const x = mid + side * (len * 0.5 - 0.017);
        b.block(reveal, [x, y, hallEnd + 0.045], [0.042, 0.077, 0.11]);
        b.rod(bronze, [x, y, hallEnd + 0.1], [x, y, hallEnd + 0.104], 0.008, 10);
      }
    }
  }
}

export function clubVault(b: Shell, id: string, connected = false, returnHall = false) {
  glazingBars(b);
  for (const { x, y, z, width, length: len } of [clubStrips.port, clubStrips.wash]) {
    const rail = y + 0.045;
    b.block(rib, [x, rail, hallEnd + 0.149], [len + 0.037, 0.074, 0.119], 0.007);
    b.block(spar, [x, rail - 0.023, hallEnd + 0.208], [len + 0.057, 0.021, 0.033], 0.004);
    b.block(['light', 0xffdaa4, 0, 0, 1.728], [x, y + 0.005, z], [len, 0.009, width]);
  }
  if (id !== 'nadir') {
    const { x, y, z: mid, width, depth } = chartTable;
    b.block(rib, [x, y - 0.04, mid], [width, 0.08, depth], 0.012);
    b.block(spar, [-6.059, 0.425, 6.587], [0.015, 0.058, 1.225], 0.004);
    for (const z of [6.103, 7.071]) {
      b.block(rib, [-6.462, 0.228, z], [0.616, 0.414, 0.073], 0.009);
      b.block(gunmetal, [-6.46, 0.018, z], [0.632, 0.036, 0.081], 0.005);
    }
  }
  const laths =
    id === 'corona' ? heart : id === 'nadir' ? (['wood', 0xa76548, 0.44, 0] as const) : lining;
  const divide = (
    x: number,
    y: number,
    u: number,
    v: number,
    clear: boolean,
    band: boolean,
    index: number,
  ) => {
    if (clear) {
      b.face(glass, [
        [x, y, hallEnd],
        [u, v, hallEnd],
        [u, v, 10],
        [x, y, 10],
      ]);
    } else soffitBoards(b, laths, index);
    if (band) roofBar(b, index);
    archRib(b, index);
    const top = u <= window + 0.001;
    const base = top ? toe - 0.013 : connected && x >= 4.26 && u <= 6.99 ? 2.45 : 0;
    b.face(
      top ? glass : heart,
      [
        [x, base, hallEnd],
        [u, base, hallEnd],
        [u, v, hallEnd],
        [x, y, hallEnd],
      ],
      1,
      x,
    );
    const lower = u > -1.24 && x < 1.24 ? (returnHall ? 2.72 : connected ? 2.64 : 0) : 0;
    b.face(
      heart,
      [
        [u, lower, transomFace],
        [x, lower, transomFace],
        [x, y, transomFace],
        [u, v, transomFace],
      ],
      0.86,
      u,
    );
  };
  for (const [index, { start, end, clear, band }] of roofPanes.entries()) {
    divide(start, roofAt(start), end, roofAt(end), clear, band, index);
  }
  const w = hallWidth - arcade;
  b.block(heart, [arcade + w / 2, archTop + 0.062, centre], [w + 0.22, 0.132, span]);
  for (const z of [hallEnd - 0.042, 10.042])
    b.block(rib, [arcade + w / 2, archTop / 2, z], [w + 0.121, archTop, 0.103]);
  b.block(rib, [hallWidth + 0.057, archTop / 2, centre], [0.114, archTop, span + 0.14]);
  b.block(
    gunmetal,
    [window, roofAt(window) / 2, hallEnd + 0.062],
    [0.211, roofAt(window), 0.188],
    0.013,
  );
}
