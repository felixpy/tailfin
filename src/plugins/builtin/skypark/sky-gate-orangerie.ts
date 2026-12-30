import type { Point } from './spec';
import { type Works, ivory, porcelain, slate, lerp, span } from './sky-gate-works';
import { type Address, brass, bronze, limestone } from './sky-gate-manor';
import { spanX } from './sky-gate-span';
import { shrub } from './sky-gate-botany';
import { retainingWall } from './sky-gate-beds';

const emerald = 0x3e5864;
const opal = 0xb8d4de;
const honey = 0xffcc83;
const eave = 5.4;
const deck = 0.17;

function vault(site: Address, lobes: number) {
  const { x, y, z, half: r, run } = site;
  const length = run - 4.6;
  const bays = Math.max(6, Math.ceil(length / 9.6));
  const rows = span(0, 1, bays);
  const arc = span(-1, 1, r > 25 ? 16 : 12);
  const side = x > 0 ? -1 : 1;
  const arch = (v: number) => {
    const crown = Math.sin(v * Math.PI);
    const wave = Math.cos((lobes * v + 0.17) * Math.PI * 2);
    const crest = crown * (0.81 - 0.21 * wave);
    const lean = 0.076 * side * crown * (0.5 - wave);
    return {
      center: x + lean * r,
      radius: r * (0.71 + 0.265 * crown - Math.abs(lean)),
      rise: 6 + r * (0.49 + 0.96 * crest),
      shift: side * r * 0.245 * (1 + wave * 0.26),
    };
  };
  const shell = (u: number, v: number, offset = 0, step = 0): Point => {
    const { center, radius, rise, shift } = arch(v);
    const a = (u * Math.PI) / 2;
    const c = Math.cos(a);
    return [
      center + Math.sin(a) * (radius + offset) + shift * c * c,
      y + eave + (rise + offset) * c,
      z + length * (2 * v - 1) + step,
    ];
  };
  return { shell, arch, arc, bays, length, rows };
}
type Vault = ReturnType<typeof vault>;

function entrance(w: Works, site: Address, roof: Vault, end: 0 | 1) {
  const { x, y, half: r } = site;
  const { arc, shell } = roof;
  const s = end === 1 ? 1 : -1;
  const face = (u: number, t: number): Point => {
    const [a, h, b] = shell(u, end);
    return [a, lerp(y + deck, h, t), b];
  };
  w.skin(
    'pavilion',
    opal,
    arc,
    [0, 1],
    face,
    (u, t) => {
      const [a, h] = face(u, t);
      return [(a - x) * 3.3, (h - y) * 3.3];
    },
    s < 0,
  );
  const width = r * 0.71;
  const door = Math.min(5.1, width * 0.38);
  const z = shell(0, end)[2];
  const at = (a: number, h: number, d: number): Point => [x + a, y + h, z + d * s];
  for (const u of arc) {
    const [a, h, b] = face(u, 0);
    w.beam('alloy', emerald, [a, Math.abs(a - x) < door ? y + 3.6 : h, b], face(u, 1), 0.17, 0.23);
  }
  w.block('alloy', slate, x, y + 3.7, z, 2 * width, 0.24, 0.37);
  for (const k of [-1, 1]) {
    const half = (width - door) * 0.5;
    w.block('ashlar', limestone, x + k * (door + half), y + 0.52, z, 2 * half, 0.87, 0.68);
    w.block('alloy', brass, x + k * (door + half), y + 1, z, 2 * half, 0.14, 0.79);
    w.beam('ceramic', ivory, at(k * door, deck, 3.36), at(k * door, 4.36, 3.36), 0.45);
    w.beam('light', honey, at(k * door, 2.5, 3.63), at(k * door, 3.91, 3.63), 0.105);
    w.beam('alloy', bronze, at(k * door, 3, 3.36), at(k * door, 4.83, 0), 0.25);
  }
  const trim = door * 1.41;
  w.skin('copper', 0x72a595, [-trim, trim], [-0.2, 3.36, 4.75], (a, d) =>
    at(a, 4.33 + 0.034 * (d - 3.36) ** 2, d),
  );
  w.beam('alloy', brass, at(-trim, 4.35, 4.75), at(trim, 4.35, 4.75), 0.26, 0.35);
  w.beam('light', honey, at(-trim, 4.16, 4.7), at(trim, 4.16, 4.7), 0.15, 0.09);
  for (const a of span(-door, door, 6))
    w.beam('alloy', bronze, at(a, deck, 0.12), at(a, 3.8, 0.12), 0.13);
}

function canopy(w: Works, site: Address, roof: Vault) {
  const { y, half: r } = site;
  const { rows, shell, arc, bays, length } = roof;
  const panes = Math.round((Math.PI * r) / 3.5);
  const courses = Math.ceil((2 * length) / bays / 3.8);
  w.skin(
    'pavilion',
    0x88b9b4,
    arc,
    rows,
    shell,
    (u, v) => [((u + 1) * 624 * panes) / 112, (912 * v * bays * courses) / 84],
    true,
  );
  const rib = Math.min(0.81, r * 0.027);
  for (const [i, v] of rows.entries()) {
    const primary = i % 3 === 0 || i === bays;
    const gauge = primary ? rib : rib * 0.45;
    const section = [
      [-0.5, -1.5, slate],
      [-0.5, 1.35, primary ? ivory : porcelain],
      [0.5, 1.35, primary ? ivory : porcelain],
      [0.5, -1.5, slate],
    ] as const;
    w.skin(
      'ceramic',
      (_, j) => section[j]![2],
      arc,
      [0, 1, 2, 3],
      (u, j) => {
        const [b, h] = section[j]!;
        return shell(u, v, h * gauge, b * gauge);
      },
    );
    w.skin(
      'ceramic',
      (_, d) => (d === 0 ? 0xb4936a : 0xe0d6c3),
      arc,
      [-0.5, 0, 0.5],
      (u, d) => shell(u, v, -1.5 * gauge, d * gauge),
      undefined,
      true,
    );
    if (primary)
      for (const joint of [-0.5, 0, 0.5]) {
        w.skin(
          'trim',
          (_, j) => (j === 1 || j === 2 ? bronze : 0xa58d68),
          [-1, 0, 1],
          [1, 0, 3, 2],
          (s, j) => {
            const [b, h] = section[j]!;
            const lip = s === 0 ? 0.018 : -0.009;
            return shell(
              joint + (s * 0.037) / r,
              v,
              h * gauge + Math.sign(h) * lip,
              b * (gauge + 2 * lip),
            );
          },
        );
      }
    for (const k of [-1, 1]) {
      const [a, , z] = shell(k, v);
      w.block('ceramic', limestone, a, y + (deck + eave) / 2, z, gauge * 2.51, eave, gauge * 1.63);
      w.block('trim', 0xcdb080, a, y + eave - 0.064, z, gauge * 3.07, 0.16, gauge * 1.77);
      w.block('trim', 0xcdb080, a, y + 0.369, z, gauge * 2.69, 0.41, gauge * 1.76);
      if (primary) {
        w.block('light', honey, a + k * gauge * 1.31, y + 3.67, z, 0.13, 1.52, 0.29);
      }
    }
  }
  for (const k of [-1, 1]) {
    const edge = (v: number, h: number, reach = 0): Point => {
      const [a, , b] = shell(k, v, reach);
      return [a, y + h, b];
    };
    w.skin(
      'pavilion',
      opal,
      rows,
      [deck, eave],
      edge,
      (v, h) => [(912 * v * bays * courses) / 84, (h - deck) * 4],
      k > 0,
    );
    w.skin('ashlar', limestone, rows, [deck, 1.04], (v, h) => edge(v, h, 0.15), undefined, k > 0);
    w.skin('alloy', brass, rows, [1.02, 1.25], (v, h) => edge(v, h, 0.19), undefined, k > 0);
    w.skin(
      'ceramic',
      ivory,
      rows,
      [eave - 0.56, eave + 0.21],
      (v, h) => edge(v, h, 0.39),
      undefined,
      k > 0,
    );
    w.skin(
      'alloy',
      bronze,
      rows,
      [-0.28, 0.41],
      (v, d) => edge(v, eave + 0.21, d),
      undefined,
      k < 0,
    );
  }
  for (const u of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) {
    const d = (u === 0 ? 0.72 : 0.14) / r;
    w.skin(
      'alloy',
      u === 0 ? brass : emerald,
      [u - d, u + d],
      rows,
      (a, v) => shell(a, v, 0.12),
      undefined,
      true,
    );
  }
  entrance(w, site, roof, 0);
  entrance(w, site, roof, 1);
}

export function house(site: Address, lobes: number) {
  const local = { ...site, x: spanX(site.x), half: spanX(site.half) };
  const roof = vault(local, lobes);
  const { x, y, z, half: r } = local;
  const { rows, arch, length } = roof;
  const bank = rows.slice(1, -1);
  const shore = (k: number) => {
    const edge = (v: number, h: number, depth: number): Point => {
      const { center, radius } = arch(v);
      return [center + radius * k * depth, y + deck + h, z + length * (2 * v - 1)];
    };
    const step = (v: number) => 0.37 + 0.079 * Math.sin((v + k * 0.18) * Math.PI * 4);
    const bankHeight = (v: number) => step(v) + 0.39 + Math.min(r * 0.003, 0.12);
    const n = Math.ceil((length * 1.62) / Math.min(10.8, r * 0.45));
    const seed = Math.round(x * 33 + z + k * 900);
    const trees = span(bank[0]!, bank.at(-1)!, n)
      .slice(0, -1)
      .map((v, i) => {
        const t = v + (0.42 * (bank.at(-1)! - bank[0]!)) / n;
        const { radius, rise } = arch(t);
        const u = Math.floor(t * roof.bays);
        const a = rows[u]!,
          b = rows[u + 1]!;
        const root = (depth: number, h: (v: number) => number): Point => {
          const l = edge(a, h(a), depth);
          const m = edge(b, h(b), depth);
          const f = (t - a) / (b - a);
          return [lerp(l[0], m[0], f), lerp(l[1], m[1], f) - 0.055, lerp(l[2], m[2], f)];
        };
        return {
          trunk: root(i % 3 === 0 ? 0.49 : 0.56, bankHeight),
          width: Math.min(8.4, radius * (0.267 + 0.062 * Math.sin(seed + 3.45 * i))),
          tall: Math.min(13.4, rise * 0.42, r * 0.46) * (1 + 0.21 * Math.cos(i * 1.76 + k)),
          seed: seed + i * 1771,
          under: root(0.764, step),
          lowerWidth: radius * 0.13,
        };
      });
    const front = (v: number): Point => {
      const [a, b, c] = edge(v, bankHeight(v), 0.39);
      return [a + k * (0.58 + 0.11 * Math.sin(v * 23)), b, c];
    };
    return { k, edge, step, bankHeight, trees, front };
  };
  return { local, roof, bank, banks: [shore(-1), shore(1)] };
}

type House = ReturnType<typeof house>;

export const waterline = 0.123;
export const channel = 0.15;

function coping(
  w: Works,
  run: readonly number[],
  base: (u: number, d: number, h: number) => Point,
) {
  const rim = [
    [0, 0.01, 0x273e3b],
    [0, waterline + 0.035, 0x47554a],
    [0.004, waterline + 0.047, 0x63756c],
    [0.004, 0.266, limestone],
    [-0.022, 0.282, 0xab9b79],
    [-0.022, 0.328, ivory],
    [0.004, 0.345, ivory],
    [0.303, 0.345, ivory],
    [0.325, 0.325, limestone],
    [0.325, 0.25, limestone],
    [0.305, 0.228, 0x63563d],
    [0.305, 0, 0x806648],
  ] as const;
  w.skin(
    'ashlar',
    (_, i) => rim[i]![2],
    run,
    rim.map((_, i) => i),
    (u, i) => {
      const [d, h] = rim[i]!;
      return base(u, d, h);
    },
  );
  w.skin('alloy', brass, run, [0.231, 0.257], (u, h) => base(u, -0.003, h));
  w.skin(
    'trim',
    (_, d) => (d === 0.238 ? 0x514638 : 0xc3a372),
    run,
    [0.201, 0.238, 0.274],
    (u, d) => base(u, d, 0.347),
  );
}

function garden(w: Works, enclosure: House, index: number) {
  const {
    local: { x, y, z, half: r, run },
    roof: { rows, arch, length },
    bank,
    banks,
  } = enclosure;
  w.block('paving', 0xd4bc97, x, y + 0.04, z, r * 2 + 4.45, 0.26, 2 * run + 12);
  for (const { k, edge, step, bankHeight, trees, front } of banks) {
    w.skin('teak', 0xf4e6ce, rows, [channel, 0.32], (v, d) => edge(v, 0.041, d), undefined, k < 0);
    w.skin(
      'basin',
      0xffffff,
      bank,
      [0, 1],
      (v, d) => edge(v, waterline, channel * d),
      (v, d) => [-1248 * (2 + index + v), 912 * k * d],
      k < 0,
    );
    coping(w, bank, (v, d, h) => {
      const [a, b, c] = edge(v, h, channel);
      return [a + k * d, b, c + (v === bank[0] ? -d : v === bank.at(-1) ? d : 0)];
    });
    const station = k < 0 ? bank[0]! : bank.at(-1)!;
    coping(w, [-1, 1], (u, d, h) => {
      const { center, radius } = arch(station);
      return [
        center + u * (channel * radius + d),
        y + deck + h,
        z + length * (2 * station - 1) + k * d,
      ];
    });
    const first = bank[0]!,
      last = bank.at(-1)!;
    const ends = (v: number) => (v <= first ? 1 : v >= last ? -1 : 0);
    const clamp = (v: number) => Math.min(last, Math.max(first, v));
    const shoulder = (v: number, h: number, inset: number): Point => {
      const u = clamp(v);
      const turn = u !== v;
      const [a, b, c] = edge(u, h, turn ? 0.67 : 0.39);
      return [a + (turn ? 0 : k * inset), b, c + ends(v) * inset];
    };
    const walls = [0, ...bank, 1];
    retainingWall(w, walls, shoulder, (v) => bankHeight(clamp(v)));
    const soil = (v: number, t: number): Point => {
      if (!t) return shoulder(v, bankHeight(v), 0.145);
      const [a, b, c] = edge(v, bankHeight(v), 0.67);
      return [a, b, c + ends(v) * 0.145];
    };
    w.skin(
      'paving',
      0x514128,
      bank,
      [0, 1],
      soil,
      (v, t) => [1248 * k * (soil(v, t)[0] - front(v)[0]), -912 * 32],
      k < 0,
    );
    w.skin('ashlar', limestone, bank, [0, 1], (v, t) => edge(v, t ? bankHeight(v) : step(v), 0.67));
    w.skin(
      'paving',
      0x53422b,
      bank,
      [0.67, 0.88],
      (v, d) => {
        const [a, b, c] = edge(v, step(v), d);
        return [a, b, c + ends(v) * 0.145];
      },
      undefined,
      k < 0,
    );
    w.skin('ashlar', limestone, bank, [0, 1], (v, t) => edge(v, t * step(v), 0.88));
    for (const v of [first, last]) {
      retainingWall(
        w,
        [0.67, 0.88],
        (d, h, inset) => {
          const [a, b, c] = edge(v, h, d);
          return [a, b, c + ends(v) * inset];
        },
        () => step(v),
      );
    }
    w.skin(
      'trim',
      (_, d) => (d === -0.059 ? 0x534938 : brass),
      walls,
      [-0.079, -0.059, -0.037],
      (v, d) => shoulder(v, 0.006, d),
    );
    w.skin(
      'light',
      (_, h) => (h < 0.09 ? 0x956b44 : honey),
      walls,
      [0.066, 0.094],
      (v, h) => shoulder(v, h, 0.012),
    );
    for (const [i, tree] of trees.entries()) {
      shrub(w, tree.trunk, tree.width, tree.tall, tree.seed, false, true);
      if (r > 21)
        shrub(w, tree.under, tree.lowerWidth, r * 0.16, tree.seed - i * 1670, i % 4 === 0);
    }
  }
}

export function vaultedHall(w: Works, site: Address, lobes: number, index = 0) {
  const enclosure = house(site, lobes);
  w.cantilever(0, () => {
    canopy(w, enclosure.local, enclosure.roof);
    garden(w, enclosure, index);
  });
}
