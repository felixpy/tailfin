import { color, mix, positionLocal, step, texture, vec3 } from 'three/tsl';
import {
  MeshStandardNodeMaterial,
  type CanvasTexture,
  type MeshStandardMaterial,
} from 'three/webgpu';
import { line } from '../../panel-markings';

export function flightNotes(sheet: CanvasTexture, source: MeshStandardMaterial) {
  const c = sheet.image.getContext('2d')!;
  c.drawImage(c.canvas, 0, 44, 536, 656, 0, 64, 536, 656);
  c.drawImage(c.canvas, 0, 38, 536, 5, 0, 44, 536, 20);
  c.save();
  c.shadowBlur = 10;
  c.shadowColor = '#2e241d92';
  c.shadowOffsetY = 4;
  c.fillStyle = '#47453f';
  c.fillRect(141, 0, 254, 63);
  c.restore();
  line(c, 481, 720, 536, 665, 4, '#ada59271');
  line(c, 484, 720, 536, 668, 3, '#ffffffab');
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.translate(48, 558);
  c.transform(1.12, -0.017, -0.23, 1.07, 0, 0);
  c.lineCap = c.lineJoin = 'round';
  const pencil = (path: string, width: number, opacity: number) => {
    c.globalAlpha = opacity;
    c.lineWidth = width;
    c.stroke(new Path2D(path));
  };
  pencil('M0 -8 l4 7 13 -19 M1 20 l5 6 10 -17', 2.8, 0.93);
  pencil(
    'M30 -18 L28 0 M26 -7 L43 -10 M43 -19 Q41 -15 41 1 ' +
      'M46 -4 Q58 -9 51 -11 C45 -13 42 6 55 -2 ' +
      'M65 -10 C52 -15 54 10 65 -9 Q63 4 68 -2 ' +
      'M78 -9 C68 -14 67 10 78 -4 L80 -19 Q75 4 81 -1 ' +
      'M93 -10 C82 -13 83 -8 90 -6 Q99 -2 84 0 ' +
      'M96 -4 C113 -9 100 -15 97 -7 Q93 5 106 -2 ' +
      'M112 -17 Q106 6 115 -2 M106 -11 L117 -13 ' +
      'M127 -11 Q112 -10 124 -5 Q133 -2 118 0',
    2.1,
    0.89,
  );
  pencil(
    'M39 11 C20 8 28 17 35 19 Q48 25 25 26 ' +
      'M45 16 L44 32 M45 22 C51 6 62 25 45 26 ' +
      'M67 17 C56 11 55 36 67 17 L68 26 M74 16 L73 26 Q76 15 82 15 ' +
      'M83 22 Q99 16 89 15 C83 14 79 31 95 24 ' +
      'M108 26 L114 9 121 25 M109 20 L119 19 M126 26 L133 8 138 26 M127 20 L137 19 ' +
      'M153 17 L162 25 M152 26 L162 15 M176 8 L168 20 182 19 M178 13 L177 26',
    2,
    0.84,
  );
  pencil('M104 29 Q137 27 187 29', 1.55, 0.61);
  c.restore();

  const m = new MeshStandardNodeMaterial({
    name: source.name,
    vertexColors: source.vertexColors,
    roughness: source.roughness,
    envMapIntensity: source.envMapIntensity,
  });
  const paper = texture(sheet);
  const graphite = paper.a.oneMinus().mul(step(positionLocal.x, 0));
  const ink = paper.rgb.mul(mix(vec3(1), color(0x213456), graphite));
  m.colorNode = ink;
  m.emissiveNode = ink.mul(color(0xffddb2)).mul(0.077);
  return m;
}
