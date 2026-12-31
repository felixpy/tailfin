import * as T from 'three/webgpu';

const interval = Math.PI / 30;
const green = 0x103834;
const red = 0xc83c28;
const ivory = 0xfff4d9;
const plane = 0.11;

type Paint = (geometry: T.BufferGeometry, color: number) => void;

function digit(n: string) {
  const a = new T.Shape();
  const hole = new T.Path();
  switch (n) {
    case '0':
      a.moveTo(0, 34);
      a.bezierCurveTo(0, 11, 10, 0, 32, 0);
      a.bezierCurveTo(54, 0, 64, 11, 64, 34);
      a.lineTo(64, 66);
      a.bezierCurveTo(64, 89, 54, 100, 32, 100);
      a.bezierCurveTo(10, 100, 0, 89, 0, 66);
      hole.moveTo(18, 34);
      hole.lineTo(18, 66);
      hole.quadraticCurveTo(18, 84, 32, 84);
      hole.quadraticCurveTo(46, 84, 46, 66);
      hole.lineTo(46, 34);
      hole.quadraticCurveTo(46, 16, 32, 16);
      hole.quadraticCurveTo(18, 16, 18, 34);
      a.holes.push(hole);
      break;
    case '1':
      a.moveTo(0, 65);
      a.lineTo(0, 84);
      a.lineTo(22, 99);
      a.lineTo(40, 99);
      a.lineTo(40, 1);
      a.lineTo(21, 1);
      a.lineTo(21, 79);
      break;
    case '2':
      a.moveTo(0, 1);
      a.lineTo(0, 16);
      a.lineTo(38, 58);
      a.bezierCurveTo(63, 87, 18, 94, 18, 69);
      a.lineTo(0, 69);
      a.bezierCurveTo(0, 111, 64, 110, 64, 71);
      a.quadraticCurveTo(64, 59, 52, 46);
      a.lineTo(26, 17);
      a.lineTo(64, 17);
      a.lineTo(64, 1);
      break;
    case '3':
      a.moveTo(0, 30);
      a.lineTo(18, 30);
      a.bezierCurveTo(19, 10, 46, 12, 46, 31);
      a.quadraticCurveTo(46, 44, 31, 44);
      a.lineTo(24, 44);
      a.lineTo(24, 59);
      a.lineTo(31, 59);
      a.bezierCurveTo(49, 59, 48, 84, 32, 84);
      a.quadraticCurveTo(20, 84, 19, 72);
      a.lineTo(1, 72);
      a.bezierCurveTo(3, 111, 63, 108, 63, 73);
      a.quadraticCurveTo(63, 59, 51, 52);
      a.quadraticCurveTo(65, 46, 65, 30);
      a.bezierCurveTo(65, -10, 1, -10, 0, 30);
      break;
    case '4':
      a.moveTo(39, 1);
      a.lineTo(39, 19);
      a.lineTo(-3, 19);
      a.lineTo(-3, 34);
      a.lineTo(31, 99);
      a.lineTo(51, 99);
      a.lineTo(17, 35);
      a.lineTo(39, 35);
      a.lineTo(39, 54);
      a.lineTo(57, 54);
      a.lineTo(57, 35);
      a.lineTo(66, 35);
      a.lineTo(66, 19);
      a.lineTo(57, 19);
      a.lineTo(57, 1);
      break;
    case '5':
      a.moveTo(4, 99);
      a.lineTo(61, 99);
      a.lineTo(61, 83);
      a.lineTo(21, 83);
      a.lineTo(20, 62);
      a.bezierCurveTo(38, 74, 65, 64, 65, 34);
      a.bezierCurveTo(65, -12, 2, -10, 0, 28);
      a.lineTo(18, 28);
      a.bezierCurveTo(22, 8, 47, 14, 47, 33);
      a.bezierCurveTo(47, 54, 27, 57, 19, 44);
      a.lineTo(2, 44);
      break;
    case '6':
      a.moveTo(39, 99);
      a.lineTo(60, 99);
      a.lineTo(36, 62);
      a.bezierCurveTo(51, 65, 65, 51, 65, 32);
      a.bezierCurveTo(65, -11, 0, -11, 0, 32);
      a.quadraticCurveTo(0, 45, 11, 60);
      hole.moveTo(32.5, 16);
      hole.bezierCurveTo(13.5, 16, 13.5, 48, 32.5, 48);
      hole.bezierCurveTo(51.5, 48, 51.5, 16, 32.5, 16);
      a.holes.push(hole);
      break;
  }
  return new T.ShapeGeometry(a, 7);
}

function seconds(paint: Paint, value: number, x: number, y: number, size: number) {
  const label = String(value);
  const width = (d: string) => (d === '1' ? 40 : 64);
  const scale = size / 100;
  let offset = -(Array.from(label).reduce((s, d) => s + width(d), 0) + 12 * (label.length - 1)) / 2;
  for (const d of label) {
    const g = digit(d)
      .scale(scale, scale, 1)
      .translate(x + offset * scale, y - 0.5 * size, plane + 0.00065);
    paint(g, green);
    offset += width(d) + 12;
  }
}

export function face(paint: Paint) {
  paint(new T.CircleGeometry(0.56, 128).translate(0, 0, plane), ivory);
  for (let i = 0; i < 60; i++) {
    const a = i * interval;
    const major = i % 5 === 0;
    const quarter = i % 15 === 0;
    if (major) {
      const r = quarter && i % 30 ? 0.351 : 0.374;
      seconds(paint, i || 60, r * Math.sin(a), r * Math.cos(a), quarter ? 0.119 : 0.097);
    }
    if (quarter) {
      const mark = new T.Shape();
      mark.moveTo(-0.022, 0.529);
      mark.lineTo(0, 0.458);
      mark.lineTo(0.022, 0.529);
      paint(new T.ShapeGeometry(mark).rotateZ(-a).translate(0, 0, plane + 0.00065), red);
    } else {
      const h = major ? 0.058 : 0.033;
      const mark = new T.PlaneGeometry(major ? 0.022 : 0.012, h);
      paint(mark.translate(0, 0.529 - h / 2, plane + 0.00065).rotateZ(-a), green);
    }
  }
}
