import { polar, turn, type Frame } from './nadir-frame';
import { orbit, rotorRadius, sector } from './nadir-lift';

const bay = 0.475;
const shoulder = 166;

function landing(frame: Frame, a: number, upper: boolean) {
  const p = frame.paint;
  const y = upper ? 890 : 735;
  const inner = upper ? 103 : 366;
  const outer = 782;
  const near = upper ? 321 : inner;
  const finish = upper ? p.iron : p.slate;
  const skin = (angle: number, arc: number, r0: number, r1: number) => {
    const start = upper ? r1 : r0,
      end = upper ? r0 : r1;
    frame.skin(
      finish,
      [
        [start, y, 0.68],
        [end, y, 0.68],
      ],
      {
        angle,
        arc,
        steps: Math.ceil(arc * 96),
        tiles: (arc * r1) / 51,
        courses: (r1 - r0) / 51,
      },
    );
  };
  const flank = sector / 2 - bay;
  for (const d of [-1, 1]) skin(a + d * (bay + flank / 2), flank, inner, outer);
  if (near > inner) skin(a, bay * 2, inner, near);
  const centre = polar(a, [orbit, y]);
  const bounds = [];
  for (let i = 0; i < 64; i++) bounds.push(polar(a - bay + (2 * bay * i) / 64, [outer, y]));
  for (let i = 0; i < 32; i++) bounds.push(polar(a + bay, [outer - ((outer - near) * i) / 32, y]));
  for (let i = 0; i < 48; i++) bounds.push(polar(a + bay - (2 * bay * i) / 48, [near, y]));
  for (let i = 0; i < 32; i++) bounds.push(polar(a - bay, [near + ((outer - near) * i) / 32, y]));
  bounds.push(bounds[0]!);
  const hole = bounds.map((point) => point.clone().sub(centre).setLength(shoulder).add(centre));
  frame.ribbon(finish, upper ? [bounds, hole] : [hole, bounds], [0.68, 0.68], (v) => [
    v.x / 50,
    v.z / 50,
  ]);
}

export function nacelle(frame: Frame, a: number) {
  const p = frame.paint;
  landing(frame, a, true);
  landing(frame, a, false);
  const center = polar(a, [orbit, 0]);
  const shell = { center, steps: 144, tiles: 21, courses: 5 };
  const throat = rotorRadius + 1.7;
  frame.skin(
    p.slate,
    [
      [throat, 930, 0.78],
      [throat, 922, 0.46],
      [throat, 891, 0.31],
      [throat, 835, 0.18],
      [throat, 773, 0.29],
      [throat, 736, 0.44],
      [153, 724, 0.72],
      [158, 721],
      [166, 720],
      [172, 722],
      [175, 730],
      [175, 738, 0.51],
    ],
    shell,
  );
  frame.skin(
    p.white,
    [
      [181, 886, 0.46],
      [181, 896, 0.9],
      [179.8, 911],
      [178, 923],
      [175, 932],
      [169, 938],
      [164, 939],
      [159, 938],
      [155, 936],
      [throat, 930, 0.78],
      [throat, 925, 0.55],
    ],
    { ...shell, courses: 1.8 },
  );
  frame.skin(
    p.silver,
    [
      [157, 937],
      [155, 936],
      [152, 933],
      [150.8, 929],
      [150.8, 923],
      [152, 922],
    ],
    shell,
  );
  for (const y of [733, 774, 880, 919]) {
    frame.skin(
      p.dark,
      [
        [153, y + 2],
        [149.4, y + 1],
        [149.4, y - 1],
        [153, y - 1.4],
      ],
      { ...shell, steps: 96 },
    );
  }
  for (let i = 0; i < 24; i++) {
    const b = (i * turn) / 24;
    frame.skin(
      p.iron,
      [
        [180, 900],
        [178.3, 923],
        [174.8, 933],
        [168.8, 938.3],
        [164, 939.25],
        [158.2, 938],
      ],
      { center, angle: b, arc: 0.011, steps: 1 },
    );
    if (i % 3 === 0) {
      frame.skin(
        p.vermilion,
        [
          [178.2, 923],
          [175, 932.2],
          [169, 938.2],
          [164, 939.22],
        ],
        { center, angle: b + 0.047, arc: 0.055, steps: 3 },
      );
    }
  }
  frame.skin(
    p.ivory,
    [
      [0, 703],
      [8, 708],
      [20, 719],
      [28, 735],
      [32, 749],
      [33, 767],
      [32, 793],
      [30, 808],
      [30, 866],
      [32.8, 893],
      [33, 911],
      [32, 921],
      [28, 935],
      [19, 949],
      [8, 957],
      [0, 960],
    ],
    { center, steps: 64, tiles: 8, courses: 5 },
  );
  frame.skin(
    p.slate,
    [
      [32, 784],
      [34, 790],
      [34, 873],
      [32, 893],
    ],
    { center, steps: 64, tiles: 8 },
  );
  frame.skin(
    p.vermilion,
    [
      [24, 942],
      [20, 948],
      [17, 952],
    ],
    { center, steps: 64 },
  );
  for (let i = 0; i < 6; i++) {
    const phi = (i * turn) / 6 + 0.2;
    const at = (r: number, h: number) => [orbit + r * Math.cos(phi), h, r * Math.sin(phi)] as const;
    frame.strut(p.iron, a, at(29, 814), at(153, 796), 6.1, 13);
    frame.strut(p.silver, a, at(31, 833), at(153, 866), 3.7, 7);
    frame.strut(p.slate, a, at(31, 860), at(152, 852), 4.8, 10);
    frame.strut(p.slate, a, at(32, 853), at(152, 800), 3.4, 7);
    frame.strut(p.iron, a, at(31, 814), at(152, 853), 3, 5);
  }
}
