import * as T from 'three/webgpu';
import { shipNames } from '@/plugins/sdk/orbital-names';
import { box, frame, disc, knob, decal, rail, type Finishes } from './cockpit-hardware';
import { silhouettes } from './cockpit-instruments';
import { handled } from './bridge-handling';
import { binding, knurledBar, padFinish } from './bridge-pad';
import type { ShipContext, ShipId } from './spec';

function cardStock(c: CanvasRenderingContext2D, type: ShipId) {
  c.fillStyle = '#ede4cd';
  c.fillRect(0, 0, 768, 384);
  const corner = type === 'corona' ? 0 : 768;
  const fold = c.createLinearGradient(corner, 384, corner ? 697 : 59, 303);
  fold.addColorStop(0, '#ad8e5f46');
  fold.addColorStop(0.35, '#b6906214');
  fold.addColorStop(0.38, '#845a3431');
  fold.addColorStop(0.404, '#ffffffe0');
  fold.addColorStop(0.49, '#fffef912');
  fold.addColorStop(1, '#fffaf300');
  c.fillStyle = fold;
  c.fillRect(0, 0, 768, 384);
  let fibre = 879;
  c.fillStyle = '#84705314';
  for (let j = 0; j < 2900; j++) {
    fibre = (Math.imul(fibre, 1664525) + 1013904223) >>> 0;
    c.fillRect((fibre & 1023) * 0.75, ((fibre >>> 12) & 511) * 0.75, 1 + (fibre >>> 30), 1);
  }
}

function sectionMark(c: CanvasRenderingContext2D, type: ShipId) {
  c.save();
  c.translate(196, 199);
  c.scale(type === 'nadir' ? 1.13 : 0.83, 1.05);
  const section = new Path2D(silhouettes[type]);
  c.fillStyle = '#bec6c1';
  c.save();
  c.clip(section, 'evenodd');
  c.fillRect(-190, -78, 380, 164);
  c.strokeStyle = '#50636c88';
  c.lineWidth = 1.3;
  c.beginPath();
  for (let i = -246; i <= 246; i += 8) {
    c.moveTo(i - 64, -80);
    c.lineTo(i + 64, 80);
  }
  c.stroke();
  c.restore();
  c.strokeStyle = '#203843';
  c.lineWidth = 3;
  c.stroke(section);
  c.strokeStyle = '#395661c7';
  c.lineWidth = 1.5;
  const guides = {
    'sky-gate': 'M-47 49 V69 M47 49 V69 M-47 61 H47 M-52 65 L-42 57 M42 65 L52 57',
    corona: 'M-176 12 V62 M176 12 V62 M-176 56 H176 M-181 61 L-171 51 M171 61 L181 51',
    nadir: 'M70 -62 H110 M70 77 H110 M100 -62 V77 M96 -58 L104 -66 M96 81 L104 73',
  };
  c.stroke(new Path2D(guides[type]));
  c.setLineDash([12, 4, 2, 4]);
  c.stroke(new Path2D(type === 'nadir' ? 'M-99 -35 H99 M0 -78 V78' : 'M-197 0 H197 M0 -67 V74'));
  c.restore();
}

export function dutyCard(ctx: ShipContext) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 384;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Missing bridge chart context');
  const type = ctx.id;
  const [title, name, value, ...checks] = (
    {
      'sky-gate': [
        'BAY DATUM',
        'CLEAR SPAN',
        ctx.layout.exits[1].origin[0] - ctx.layout.exits[0].origin[0] + ' M',
        'PORT LOCK',
        'STBD LOCK',
        'ZERO RETURN',
      ],
      corona: ['RING BUS', '8 × 3 FAN', '4 LIFT', 'RING FEED', 'LIFT TRIM', 'BUS TIE'],
      nadir: [
        'OPTICS',
        'VERT SPAN',
        ctx.layout.eye[1] + 1139 + ' M',
        'FOCUS',
        'SIGHT ZERO',
        'RATE TRIM',
      ],
    } as const
  )[type];
  cardStock(c, type);
  c.fillStyle = '#9f4830';
  c.fillRect(0, 0, 768, 13);
  c.fillRect(0, 363, 768, 5);
  const ink = '#203843';
  c.fillStyle = ink;
  c.textBaseline = 'middle';
  c.font = 'bold 36px ui-monospace,monospace';
  c.fillText(title, 29, 63);
  c.font = 'bold 24px ui-monospace,monospace';
  c.fillText(shipNames[type].code + ' / WATCH', 542, 63);
  c.fillRect(29, 98, 710, 4);
  c.fillRect(378, 101, 2, 240);
  sectionMark(c, type);
  c.font = 'bold 24px ui-monospace,monospace';
  c.fillText(name, 34, 317);
  c.font = 'bold 35px ui-monospace,monospace';
  c.textAlign = 'right';
  c.fillText(value, 349, 317);
  c.textAlign = 'left';
  c.font = 'bold 29px ui-monospace,monospace';
  const marks = [
    'M-24 -2 Q-15 3 -8 17 Q-4 7 27 -28 L10 -7',
    'M-18 -5 Q-9 2 -4 14 Q3 -5 37 -24',
    'M-16 -7 L-5 16 C4 1 21 -17 35 -20 L26 -17',
  ];
  const shift = { 'sky-gate': 0, corona: 1, nadir: 2 }[type];
  checks.forEach((check, i) => {
    const y = 146 + i * 78;
    if (i) {
      c.fillStyle = '#908c7b';
      c.fillRect(399, y - 40, 334, 2);
    }
    c.fillStyle = ink;
    c.fillText(check, 412, y);
    c.strokeStyle = '#49575a';
    c.lineWidth = 2;
    c.strokeRect(667, y - 16, 32, 32);
    c.save();
    c.translate(682 + i * 2, y - 1 + shift - i);
    c.rotate(0.104 * (i - shift));
    c.lineWidth = 3.1 + 0.25 * shift;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.strokeStyle = '#1e4d8aed';
    c.stroke(new Path2D(marks[(i + shift) % 3]));
    c.restore();
  });
  const shadow = c.createRadialGradient(382, 18, 38, 382, 18, 187);
  shadow.addColorStop(0, '#3d2b2370');
  shadow.addColorStop(1, '#5d352a00');
  c.save();
  c.scale(1, 0.53);
  c.fillStyle = shadow;
  c.fillRect(0, 0, 768, 244);
  c.restore();
  const map = ctx.bag.track(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return ctx.bag.track(
    new T.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.063,
      roughness: 0.79,
      envMapIntensity: 0.14,
    }),
  );
}

type Paper = T.MeshStandardMaterial;
function folio(p: T.Group, m: Finishes, map: Paper) {
  box(p, m.carbon, [0, 0, 2], [330, 162, 15], 9);
  const card = frame(p, [1, 0, 9], 0, 0, 0.016);
  box(card, m.liner, [6, -2, 1], [253, 148, 4], 2);
  box(card, m.ivory, [2, 0, 4], [247, 142, 4], 1).rotation.z = -0.021;
  box(card, m.ivory, [0, 0, 8], [246, 138, 4], 1);
  decal(card, map, [0, 1, 10.3], 241, 132, [0, 0, 768, 384]);
  const jaw = frame(p, [0, 66, 18]);
  box(jaw, m.satin, [0, 0, 0], [111, 19, 18], 5);
  box(jaw, m.rubber, [0, -11, 6], [80, 15, 6], 3);
  rail(jaw, m.edge, [-38, 5, 10], [38, 5, 10], 8, 7, 3);
  for (const s of [-1, 1]) disc(jaw, m.liner, [s * 47, 0, 10], 6, 3, 10);
  const pencil = frame(p, [-143, 0, 19]);
  disc(pencil, m.accent, [0, 9, 0], 8, 112, 16).rotation.x = -Math.PI / 2;
  for (const s of [-1, 1]) {
    box(pencil, m.rubber, [0, 38 * s, 0], [26, 16, 23], 6);
    box(pencil, m.satin, [0, 38 * s, 11], [22, 8, 4], 2);
  }
  disc(pencil, m.satin, [0, -74, 0], 2, 16, 16, 7.8).rotation.x = -Math.PI / 2;
  disc(pencil, m.rubber, [0, -56, 0], 7.8, 20, 16, 8.2).rotation.x = -Math.PI / 2;
  for (const y of [-63, -59, -55, -51, -47]) {
    disc(pencil, m.rubber, [0, y, 0], 8.6, 2.6, 16).rotation.x = -Math.PI / 2;
  }
  disc(pencil, m.satin, [0, 66, 0], 8.2, 3, 16).rotation.x = -Math.PI / 2;
  disc(pencil, m.rubber, [0, 71, 0], 8, 8, 16, 7).rotation.x = -Math.PI / 2;
  disc(pencil, m.satin, [0, 77, 0], 4.6, 5, 16).rotation.x = -Math.PI / 2;
}

function detents(p: T.Group, m: Finishes, id: ShipId) {
  if (id === 'sky-gate') {
    for (const s of [-1, 1]) {
      const latch = frame(p, [s * 74, 0, 9]);
      box(latch, m.satin, [0, 0, 0], [124, 137, 12], 7);
      box(latch, m.carbon, [0, 0, 10], [113, 127, 16], 6);
      for (const f of [-1, 1]) box(latch, m.liner, [48 * f, 0, 24], [13, 106, 23], 5);
      const clip = frame(latch, [0, 0, 20], -0.27);
      box(clip, m.rubber, [0, 0, 7], [73, 99, 28], 7);
      box(clip, m.accent, [0, 22, 24], [73, 39, 14], 5);
      box(clip, m.ivory, [0, -16, 22], [43, 7, 3], 1);
    }
  } else if (id === 'corona') {
    disc(p, m.carbon, [0, 0, 10], 78, 25, 44);
    disc(p, m.satin, [0, 0, 25], 67, 12, 40);
    knob(p, m, [0, 0, 32], 51, 0.55);
    for (const s of [-1, 1]) {
      disc(p, m.rubber, [113 * s, 0, 16], 38, 12, 22);
      knob(p, m, [113 * s, 0, 22], 28, s * 0.57, true);
    }
  } else {
    box(p, m.rubber, [0, 0, 10], [237, 125, 27], 8);
    const drum = frame(p, [0, 0, 25], 0, Math.PI / 2);
    disc(drum, m.satin, [0, 0, 0], 44, 237, 24);
    disc(drum, m.carbon, [0, 0, 0], 47, 152, 28);
    for (const s of [-1, 1]) {
      disc(drum, m.red, [0, 0, s * 83], 48, 12, 28);
      box(p, m.fascia, [116 * s, 0, 18], [38, 146, 69], 11);
    }
    for (let k = -3; k <= 3; k++)
      box(
        p,
        m.edge,
        [0, 46 * Math.sin(k * 0.37), 25 + 46 * Math.cos(k * 0.37)],
        [104, 4, 5],
      ).rotation.x = -k * 0.37;
  }
}

export function shelf(arm: T.Group, m: Finishes, id: ShipId, side: number, map: Paper) {
  box(arm, m.liner, [0, 104, -312], [338, 47, 151], 10);
  const top = frame(arm, [0, 138, -317], -1.27);
  box(top, m.fascia, [0, 0, -11], [333, 159, 26], 12);
  if (side === (id === 'nadir' ? 1 : -1)) folio(top, m, map);
  else detents(top, m, id);
}

export function wristSupport(g: T.Group, m: Finishes, ctx: ShipContext) {
  const { id } = ctx;
  box(g, m.rubber, [0, -804, -917], [1223, 66, 188], 22);
  if (id === 'nadir') {
    const grip = frame(g, [0, -727, -896], 0, Math.PI / 2);
    disc(grip, m.satin, [0, 0, 0], 28, 1086, 24);
    handled(
      knurledBar(disc(grip, m.grip, [0, 0, 0], 35, 734, 30), ctx),
      [-8, 33, -92],
      [39, 38, 138],
    );
    for (const s of [-1, 1]) {
      disc(grip, m.satin, [0, 0, 366 * s], 37, 14, 24);
      disc(grip, m.red, [0, 0, 391 * s], 33, 32, 24);
      const joint = frame(g, [s * 493, -727, -896]);
      box(joint, m.fascia, [0, -27, 0], [81, 124, 101], 16);
      disc(joint, m.satin, [0, -18, 52], 18, 9, 16);
      disc(joint, m.liner, [0, -18, 58], 10, 7, 6);
    }
  } else if (id === 'corona') {
    const pad = frame(g, [0, -766, -899]);
    const arch = (y: number) =>
      new T.CatmullRomCurve3(
        Array.from({ length: 9 }, (_, i) => {
          const t = (i - 4) / 4;
          return new T.Vector3(559 * t, y, 10 - 31 * t * t);
        }),
      );
    const leather = new T.TubeGeometry(arch(0), 32, 33, 32).scale(1, 1, 1.66);
    const trim = new T.TubeGeometry(arch(-14), 32, 40, 14).scale(1, 0.7, 1.64);
    pad.add(
      handled(binding(new T.Mesh(leather, padFinish(ctx)), true), [-121, 30, 32], [284, 32, 65]),
      new T.Mesh(trim, m.satin),
    );
    for (const s of [-1, 1]) {
      const end = frame(pad, [557 * s, -8, -35], 0, 0.18 * s);
      box(end, m.edge, [0, 0, 0], [53, 78, 154], 19);
      box(end, m.satin, [0, 0, 0], [13, 81, 158], 6);
    }
  } else {
    const hide = padFinish(ctx);
    for (const s of [-1, 1]) {
      handled(
        binding(box(g, hide, [s * 295, -773, -915], [560, 66, 164], 22)),
        [-s * 48, 27, 18],
        [186, 32, 81],
        s > 0 ? 0.96 : 0.83,
      );
      box(g, m.satin, [s * 293, -809, -824], [554, 10, 11], 4);
      box(g, m.carbon, [s * 583, -775, -916], [39, 64, 180], 16);
      box(g, m.satin, [s * 572, -774, -916], [5, 65, 181], 2);
    }
    box(g, m.liner, [0, -779, -914], [29, 49, 163], 8);
  }
}
