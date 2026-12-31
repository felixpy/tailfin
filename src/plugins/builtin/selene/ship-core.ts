import { Yard, iron, ivory, ochre, polar, steel, tau, white } from './ship-fabrication';

export function bearing() {
  const y = new Yard();
  const { alloy, enamel, oxide, blanket } = y;
  oxide.revolve(
    0x293239,
    [
      [-319, 774],
      [-319, 949],
      [-269, 984],
      [269, 984],
      [319, 949],
      [319, 774],
      [-319, 774],
    ],
    96,
  );
  for (const side of [-1, 1]) {
    const sleeve: [number, number, number][] = [
      [207, 939, 0.54],
      [249, 1068, 0.76],
      [314, 1125, 1],
      [669, 1125, 1],
      [743, 1113, 0.97],
      [809, 1080, 0.92],
      [851, 1019, 0.89],
      [851, 951, 0.82],
      [811, 935, 0.39],
      [259, 935, 0.35],
      [207, 939, 0.38],
    ];
    const profile = sleeve.map(([z, r, d]) => [z * side, r, d] as const);
    if (side < 0) profile.reverse();
    alloy.revolve(0x767e81, profile, 96);
    enamel.band(ivory, side * 829, 1074, 69, 67, 96);
    alloy.band(steel, side * 857, 1027, 23, 42, 96);
    alloy.band(0xb68c50, side * 811, 958, 54, 28, 96);
    alloy.band(iron, side * 238, 1086, 94, 102, 96);
    enamel.band(white, side * 270, 1112, 39, 51, 96);
    for (let i = 0; i < 24; i++) {
      const arc = tau / 24;
      const wedge = { angle: i * arc + 0.003, span: arc - 0.006 };
      const chamfer = [
        [307, 1105],
        [327, 1142],
        [681, 1142],
        [748, 1124],
        [801, 1088],
        [801, 1067],
      ];
      const plates = chamfer.map(([z, r]) => [z! * side, r!] as const);
      if (side < 0) plates.reverse();
      blanket.revolve(i % 6 ? white : ivory, plates, 5, wedge);
      if (i % 4 === 2) {
        const a = (i + 0.5) * arc;
        alloy.shoe(iron, a, 1134, side * 589, 29, 126, 175);
        alloy.shoe(steel, a, 1162, side * 619, 11, 96, 73);
      }
    }
  }
  for (let k = 0; k < 48; k++) {
    const a = (k * tau) / 48;
    alloy.block(0x414a50, polar(a, 1004, 0), 73, 89, 470, a);
    alloy.bar(steel, polar(a, 1032, -219), polar(a + 0.098, 1032, 219), 24, 8);
    if (k % 4 === 0) alloy.shoe(ochre, a, 1030, 0, 19, 83, 130);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3;
    for (const z of [-1, 1]) {
      alloy.shoe(iron, a, 1009, z * 428, 169, 769, 487);
      enamel.shoe(ivory, a, 1144, z * 429, 63, 668, 437);
      for (const side of [-1, 1]) {
        const angle = a + side * 0.441;
        alloy.shoe(steel, angle, 1120, z * 570, 71, 185, 224);
      }
    }
  }
  return y;
}

export function core() {
  const y = new Yard();
  const { alloy, oxide, enamel, blanket, lit } = y;
  oxide.revolve(
    0x282322,
    [
      [-1252, 0],
      [-1252, 382],
      [-1074, 519],
      [-981, 697],
      [-842, 742],
      [-650, 808],
      [-406, 808],
      [-366, 745],
      [366, 745],
      [406, 800],
      [754, 800],
      [901, 735],
      [1025, 805],
      [1025, 0],
    ],
    64,
  );
  alloy.revolve(
    steel,
    [
      [-1238, 378, 0.5],
      [-1238, 432],
      [-1164, 468],
      [-1164, 528],
      [-1099, 557],
      [-1099, 583],
      [-1044, 621],
      [-1030, 706],
      [-982, 772],
    ],
    64,
  );
  alloy.band(ochre, -1115, 562, 40, 56, 64);
  alloy.band(iron, -1203, 462, 22, 56, 64);
  alloy.band(iron, -1014, 793, 37, 90, 64);
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16,
      span = tau / 16;
    const wedge = { angle: a + 0.007, span: span - 0.014 };
    enamel.revolve(
      i % 3 === 1 ? ivory : white,
      [
        [-1104, 581, 0.67],
        [-1078, 733],
        [-974, 803],
        [-941, 817],
        [-941, 782, 0.5],
      ],
      6,
      wedge,
    );
    blanket.revolve(
      white,
      [
        [-816, 845],
        [-398, 845],
      ],
      6,
      wedge,
    );
    blanket.revolve(
      ivory,
      [
        [403, 836],
        [759, 826],
      ],
      6,
      wedge,
    );
    const b = a + span / 2;
    alloy.block(iron, polar(b, 799, -994), 67, 64, 72, b);
    enamel.block(ivory, polar(b, 838, -994), 22, 55, 60, b);
    oxide.block(iron, polar(b, 651, -1098), 48, 52, 21, b);
    alloy.revolve(
      steel,
      [
        [-1130, 0],
        [-1130, 13],
        [-1124, 19],
        [-1103, 19],
      ],
      8,
      { origin: polar(b, 651, 0) },
    );
    alloy.block(iron, polar(b, 495, -1169), 43, 47, 27, b);
    alloy.revolve(
      ivory,
      [
        [-1192, 0],
        [-1192, 12],
        [-1188, 17],
        [-1178, 17],
      ],
      8,
      { origin: polar(b, 495, 0) },
    );
    if (i % 4 === 0) lit.block(0xffce8c, polar(b, 651, -1132), 11, 16, 8, b);
    if (i % 2 === 0) {
      alloy.block(iron, polar(b, 850, -633), 45, 146, 223, b);
      enamel.block(ivory, polar(b, 876, -616), 37, 119, 163, b);
      for (let t = 0; t < 5; t++) {
        oxide.block(iron, polar(b, 898, -670 + 21 * t), 15, 91, 11, b);
      }
    }
  }
  alloy.band(iron, -877, 854, 133, 87, 64);
  alloy.band(ochre, -904, 864, 36, 38, 64);
  alloy.band(steel, -836, 876, 25, 64, 64);
  enamel.band(ivory, -380, 858, 75, 63, 64);
  enamel.band(ivory, 380, 849, 73, 60, 64);
  alloy.band(steel, 776, 847, 56, 94, 64);
  alloy.band(ochre, 805, 819, 44, 77, 64);
  for (let k = 0; k < 32; k++) {
    const a = (k * tau) / 32;
    alloy.block(iron, polar(a, 832, -930), 101, 62, 141, a);
    alloy.block(ivory, polar(a, 889, -913), 26, 52, 39, a);
  }
  return y;
}

export function boom() {
  const y = new Yard();
  y.oxide.revolve(0x2f3841, [
    [-2010, 0],
    [-2010, 363],
    [-1920, 482],
    [-1340, 645],
    [-1200, 417],
    [-1200, 0],
  ]);
  y.alloy.band(iron, -1910, 503, 128, 101);
  y.alloy.band(steel, -1290, 638, 102, 131);
  return y;
}
