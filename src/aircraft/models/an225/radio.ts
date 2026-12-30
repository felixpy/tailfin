import type { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import { pedestal } from '../pedestal';
import { line } from '../../panel-markings';

const selectors = [
  ['СПУ', 'УКВ 1', 'УКВ 2', 'КВ 1', 'КВ 2'],
  ['АРК 1', 'АРК 2', 'КУРС', 'МАЯК', 'СИГНАЛ'],
];
const buttons = [
  ['РС 1', 'РС 2', 'РС 3', 'РС 4', '1', '2', '3'],
  ['КВ 1', 'КВ 2', 'ДМВ', 'СПУ', '4', '5', '6'],
  ['АРК 1', 'АРК 2', 'РСБН', 'КУРС', '7', '8', '9'],
  ['ЭКИП', 'ЗЕМЛЯ', 'ВЫЗ', 'ПРМ', 'СБР', '0', 'ВВОД'],
];

export function mriyaRadio(deck: THREE.Object3D, bag: DisposableBag) {
  if (typeof document === 'undefined' || !deck.getObjectByName('PilotStation')) return;
  const { c, ink, part, face, label, key, tray, install } = pedestal(bag, 42, 2.528);
  tray(-73, 7968, 191, 245, 0x31434e);
  tray(95, 7968, 143, 245, 0x293741);
  label('СВЯЗЬ', 145, 159, 29, 245);
  face(-73, 7870, 4, 138, 19, 0, 139, 290, 40);
  label('КАНАЛ', 447, 159, 29, 202);
  face(95, 7870, 4, 103, 19, 323, 139, 246, 40);
  buttons.forEach((row, j) =>
    row.forEach((text, i) => key(text, 48 * i - 145, 7912 + j * 46, 23, 33, 29)),
  );
  for (const side of [-1, 1]) {
    const x = side * 225;
    const names = selectors[side < 0 ? 0 : 1]!;
    tray(x, 7960, 99, 531, 0x3d5867);
    names.forEach((name, i) => {
      const z = 7749 + 105 * i;
      const u = i * 200,
        v = 196 + (side > 0 ? 230 : 0);
      const angle = side * (i * 0.61 - 1.14);
      part(new THREE.CylinderGeometry(27, 30, 6, 18).translate(x, 6, z), 0x18232d);
      part(new THREE.CylinderGeometry(22.6, 25, 5, 18).translate(x, 11, z), 0x667781, 0.4, 0.59);
      c.save();
      c.translate(u, v);
      for (let j = -6; j <= 6; j++) {
        const a = j * 0.374,
          l = j % 3 ? 33 : 30;
        line(
          c,
          100 + l * 2 * Math.sin(a),
          112 - l * 2 * Math.cos(a),
          100 + 76 * Math.sin(a),
          112 - 76 * Math.cos(a),
          j % 3 ? 2 : 4.5,
          ink,
        );
      }
      label(name, 100, 198, 22, 126);
      face(x, z - 1.5, 4.4, 98, 109, u, v, 200, 218);
      c.restore();
      c.save();
      c.translate(u + 100, v + 112);
      c.rotate(angle);
      c.fillStyle = '#20313f';
      c.fillRect(-4, -40, 8, 46);
      c.restore();
      face(x, z, 38, 41, 41, u + 59, v + 71, 82, 82);
      for (let j = 0; j < 14; j++) {
        const a = (Math.PI * 2 * j) / 14;
        part(
          new THREE.CylinderGeometry(1.55, 1.75, 19, 5).translate(
            x + 21.7 * Math.sin(a),
            24,
            z + 21.7 * Math.cos(a),
          ),
          0x9facae,
          0.55,
          0.17,
        );
      }
    });
  }
  for (const [j, name] of ['ВЗЛ', 'НОМ', 'КР', 'МГ'].entries()) {
    label(name, 856, 691 + 77 * j, 24, 46);
    line(c, 888, 691 + 77 * j, 918, 691 + 77 * j, 4, ink);
  }
  face(-174, 7586, 71, 32, 225, 827, 666, 97, 286);
  install(deck);
}
