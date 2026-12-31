import { underSpectacles } from './suite-spectacles';
type Sheet = CanvasRenderingContext2D;
const blue = '#143541';
const ivory = '#eee2be';
const gold = '#e4b66f';
const islands = [
  [
    [-102, 78, 0.78, 96, 134],
    [87, -49, 0.544, 54, 114],
    [-34, -82, -0.38, 13, 39],
    [67, 98, 0.32, 14, 29],
  ],
  [
    [-84, 7, -0.101, 103, 207],
    [103, -69, -0.12, 63, 154],
    [99, 104, 0.278, 41, 78],
  ],
  [
    [-23, -12, -1.01, 46, 103],
    [72, 75, 1.205, 24, 72],
    [61, -111, -1.35, 11, 48],
    [-118, 116, -0.314, 19, 45],
  ],
] as const;

export function hydrography(c: Sheet, plate: number) {
  c.save();
  c.beginPath();
  c.rect(-113, -113, 226, 226);
  c.clip();
  c.fillStyle = blue;
  c.fillRect(-113, -113, 226, 226);
  c.strokeStyle = '#506c6f';
  c.lineWidth = 0.61;
  c.beginPath();
  for (let i = -4; i <= 4; i++) {
    c.moveTo(-113, i * 25);
    c.lineTo(113, i * 25);
    c.moveTo(i * 25, -113);
    c.lineTo(i * 25, 113);
  }
  c.stroke();
  for (const [x, y, angle, w, h] of islands[plate]!) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    for (let j = -3; j < 10; j++) {
      c.beginPath();
      for (let i = 0; i < 156; i++) {
        const a = (i * Math.PI) / 78;
        const cape =
          0.841 +
          0.118 * Math.sin(5 * a + x) +
          0.093 * Math.cos(8 * a + y) +
          0.049 * Math.sin(14 * a + x) +
          0.034 * Math.sin(31 * a + y);
        const swell = j > 0 ? 1 - j * 0.093 : 1 - j * 0.091;
        const r = (0.86 * cape + 0.12) * swell;
        c.lineTo(
          w * (r * Math.cos(a) + 0.117 * Math.sin(2 * a) * swell) - j * 0.268,
          h * r * Math.sin(a),
        );
      }
      c.closePath();
      if (!j) {
        c.fillStyle = '#325558';
        c.fill();
      }
      c.lineWidth = j === 0 ? 1.45 : 0.744;
      c.strokeStyle = j === 0 ? gold : j < 0 ? '#618895' : '#adac85';
      c.stroke();
    }
    c.restore();
  }
  c.fillStyle = ivory;
  c.font = '7px Georgia, serif';
  c.textAlign = 'center';
  for (let i = 0; i < 53; i++) {
    const x = 99 * Math.cos(i * 7.12 + plate + 1),
      y = 102 * Math.sin(i * 5.02 + plate);
    const offshore = islands[plate]!.every(([u, v, a, w, h]) => {
      const dx = (x - u) * Math.cos(a) + (y - v) * Math.sin(a);
      const dy = (y - v) * Math.cos(a) - (x - u) * Math.sin(a);
      return (dx / w) ** 2 + (dy / h) ** 2 > 1.76;
    });
    if (offshore) c.fillText(String(7 + (i % 17)), x, y);
  }
  c.restore();
}

const titles = [
  'ALMANAC',
  'PASSAGES',
  'ISLANDS',
  'BELVEDERE',
  'THE SOUND',
  'CLOUDS',
  'FIELD BOOK',
  'DRIFT',
  'NORTHING',
  'GARDENS',
  'WAYPOINTS',
  'SKY ATLAS',
  'WEST WIND',
  'MERIDIAN',
  'CURRENTS',
  'TIDAL LOG',
  'WILDFIRE',
  'CIRRUS',
  'THE GATE',
  'FIRST LIGHT',
  'SAILING',
  'EAST BANK',
  'THE REEF',
  'SUNDIAL',
];

function folio(c: Sheet) {
  const gutter = c.createLinearGradient(0, 0, 732, 0);
  for (const [t, color] of [
    [0, '#cdbf9f'],
    [0.04, '#e7dabc'],
    [0.32, '#ebe2cb'],
    [0.458, '#ded4bb'],
    [0.499, '#806447'],
    [0.55, '#e5dcc1'],
    [0.86, '#eee7d4'],
    [1, '#c8b889'],
  ] as const)
    gutter.addColorStop(t, color);
  c.fillStyle = gutter;
  c.fillRect(-4, -4, 740, 504);
  c.fillStyle = '#725235';
  c.textAlign = 'center';
  c.font = '12px Georgia, serif';
  c.fillText('I V     /     T H E   I S L A N D S', 177, 48);
  c.font = 'italic 29px Georgia, serif';
  c.fillText('Over the Sound', 177, 96);
  c.strokeStyle = '#a77c50';
  c.strokeRect(136, 112, 84, 1.23);
  c.textAlign = 'left';
  c.font = '15px Georgia, serif';
  c.fillStyle = '#473b31';
  const lines = [
    'We saw the shadow of our ship first.',
    'It slid along the western shore, over',
    'a scatter of blue roofs, then slipped',
    'out to sea as we turned for the sound.',
    '',
    'From this height the island seemed',
    'as small as a leaf. I laid the old chart',
    'on the seat beside the glass and found',
    'the narrow passage between the reefs.',
    '',
    'There, just north of the last mooring,',
    'a single sail was coming home.',
  ];
  for (const [i, line] of lines.entries()) c.fillText(line, 47, 143 + i * 20);
  c.fillStyle = '#6e492f';
  c.textAlign = 'center';
  c.font = '12px Georgia, serif';
  c.fillText('48', 177, 462);
  c.fillText('49', 556, 462);
  c.fillText('P L A T E    X I I', 556, 48);
  c.strokeRect(421, 81, 270, 270);
  c.save();
  c.translate(556, 216);
  c.scale(1.17, 1.17);
  hydrography(c, 0);
  c.restore();
  c.font = 'italic 19px Georgia, serif';
  c.fillText('North Sound', 556, 387);
  c.font = '12px Georgia, serif';
  c.fillText('THE WESTERN PASSAGE', 556, 411);
  underSpectacles(c);
}

export function bindery(c: Sheet) {
  c.save();
  c.translate(2040, 8);
  c.rotate(Math.PI / 2);
  folio(c);
  c.restore();
  c.save();
  for (const [i, title] of titles.entries()) {
    c.save();
    c.translate(1544 + 82 * (i % 6), 756 + 64 * Math.floor(i / 6));
    c.fillStyle = ['#382e29', '#3c2723', '#16333d', '#343228'][i % 4]!;
    c.fillRect(0, 0, 82, 64);
    c.strokeStyle = gold;
    c.lineWidth = 1.6;
    c.strokeRect(5, 5, 72, 54);
    c.strokeRect(8, 8, 66, 48);
    c.textAlign = 'center';
    c.fillStyle = gold;
    c.font = 'bold 10px Georgia, serif';
    c.fillText(title, 41, 27, 62);
    c.fillRect(35, 33, 12, 1);
    c.font = 'italic 11px Georgia, serif';
    c.fillText('Nº ' + (i + 1), 41, 49);
    c.restore();
  }
  c.restore();
}

export function stamp(c: Sheet, i: number, x: number, y: number) {
  c.save();
  c.translate(x, y);
  c.fillStyle = ['#493328', '#392420', '#173542'][i % 3]!;
  c.fillRect(0, 0, 54, 41);
  c.strokeStyle = gold;
  c.lineWidth = 1;
  c.strokeRect(4, 4, 46, 33);
  c.textAlign = 'center';
  c.fillStyle = gold;
  c.font = 'bold 8px Georgia, serif';
  c.fillText(titles[i]!, 27, 18, 41);
  c.font = 'italic 8px Georgia, serif';
  c.fillText('Vol. ' + (i + 1), 27, 30);
  c.restore();
}
