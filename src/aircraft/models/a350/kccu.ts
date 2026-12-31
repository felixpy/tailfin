import type { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import { pedestal } from '../pedestal';
import { line } from '../../panel-markings';
import { isMesh } from '../../mesh';

const keys = [
  ['DIR', 'A', 'B', 'C', 'D', 'E', 'F', 'INIT'],
  ['PERF', 'G', 'H', 'I', 'J', 'K', 'L', 'DATA'],
  ['F-PLN', 'M', 'N', 'O', 'P', 'Q', 'R', 'NAV'],
  ['ATC', 'S', 'T', 'U', 'V', 'W', 'X', 'OIS'],
  ['CLR', 'Y', 'Z', '1', '2', '3', '4', 'SP'],
  ['±', '5', '6', '7', '8', '9', '0', 'ENT'],
];
const functions = [
  ['ESC', 'TAB'],
  ['/', '.'],
  ['←', '→'],
  ['↑', '↓'],
  ['PREV', 'NEXT'],
  ['KBD', 'CCD'],
  ['BKSP', 'VAL'],
];

function uncoverLevers(panel: THREE.Object3D, bag: DisposableBag) {
  for (const node of panel.children) {
    if (!isMesh(node) || Array.isArray(node.material)) continue;
    if (node.material.name !== 'Panel' && node.material.name !== 'Rubber') continue;
    const { index } = node.geometry;
    const p = node.geometry.getAttribute('position');
    if (!index || !p) continue;
    function fairing(i: number) {
      const station = p.getZ(i) + 36.895;
      const y = p.getY(i);
      return (
        Math.abs(p.getX(i)) < 0.086 && station > 5.448 && station < 5.788 && y > 0.514 && y < 0.616
      );
    }
    const keep: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2);
      if (!(fairing(a) && fairing(b) && fairing(c))) keep.push(a, b, c);
    }
    if (keep.length < index.count) node.geometry = bag.track(node.geometry.clone().setIndex(keep));
  }
}

function thrustQuadrant({ part, c, ink, face, label }: ReturnType<typeof pedestal>) {
  const crown = (station: number) => 99 - 0.00135 * (station - 5621) ** 2;
  function arch(x: number, width: number, start: number, end: number, drop: number, tint: number) {
    const h = (z: number) => crown(z) - drop - 1;
    const mid = (start + end) / 2;
    const shape = new THREE.Shape();
    shape.moveTo(start, 6);
    shape.lineTo(start, h(start));
    shape.quadraticCurveTo(mid, 2 * h(mid) - (h(start) + h(end)) / 2, end, h(end));
    shape.lineTo(end, 6);
    shape.closePath();
    const rail = new THREE.ExtrudeGeometry(shape, {
      depth: width - 2,
      bevelSize: 1,
      bevelThickness: 1,
      bevelSegments: 1,
      curveSegments: Math.ceil((end - start) / 16),
    });
    part(rail.rotateY(-Math.PI / 2).translate(x + width / 2 - 1, 0, 0), tint, 0.48, 0.28);
  }

  const housing = 0x424f5c;
  part(new THREE.BoxGeometry(196, 7, 378).translate(0, 3.5, 5621), 0x141d25);
  arch(0, 60, 5433, 5809, 0, housing);
  for (const side of [-1, 1]) {
    const x = 46 * side;
    arch(side * 80, 36, 5433, 5809, 0, housing);
    arch(x, 32, 5452, 5790, 31, 0x0b1016);
    arch(x, 32, 5433, 5451, 0, housing);
    arch(x, 32, 5791, 5809, 0, housing);
    part(
      new THREE.CylinderGeometry(14, 15, 25, 20).rotateX(-0.288).translate(x, 77, 5659),
      0x181f29,
    );
    part(
      new THREE.CylinderGeometry(11, 11, 4, 20)
        .rotateZ(Math.PI / 2)
        .translate(96 * side, 207.5, 5617),
      0xbd2421,
    );
  }
  for (const [i, [name, station]] of (
    [
      ['TOGA', 5469],
      ['FLX', 5549],
      ['CL', 5652],
      ['IDLE', 5724],
      ['REV', 5774],
    ] as const
  ).entries()) {
    const y = 550 + 88 * i;
    label(name, 110, name === 'FLX' ? y - 16 : y, 34, 104);
    if (name === 'FLX') label('MCT', 110, y + 17, 34, 104);
    line(c, 31, y, 50, y, 5, ink);
    line(c, 170, y, 189, y, 5, ink);
    for (const side of [-1, 1])
      face(
        80 * side,
        station,
        crown(station),
        33,
        16,
        26,
        y - 38,
        168,
        76,
        -0.0027 * (station - 5621),
      );
  }
}

export function airbusConsole(deck: THREE.Object3D, bag: DisposableBag) {
  const panel = deck.getObjectByName('Cockpit');
  if (typeof document === 'undefined' || !panel) return;
  uncoverLevers(panel, bag);
  const fittings = pedestal(bag, 36.895, 0.5205);
  thrustQuadrant(fittings);
  const { part, key, tray, label, face, install } = fittings;
  for (const side of [-1, 1]) {
    const x = 109.5 * side;
    tray(x, 5319, 198, 134, 0x263240);
    tray(145.5 * side, 5576, 72, 290, 0x303d4b);
    keys.forEach((row, j) =>
      row.forEach((name, i) =>
        key(name, x + 25 * (i - 3.5), 5264 + j * 22, 13, 17, 16, i === 0 || i === 7),
      ),
    );
    functions.forEach((row, j) =>
      row.forEach((name, i) =>
        key(name, side * 145.5 + (i - 0.5) * 33, 5453 + j * 41, 17.5, 20, 20),
      ),
    );
    label('KCCU   ' + (side < 0 ? '1' : '2'), 342, 572 + 96 * Number(side > 0), 39, 235);
    face(x, 5230, 0, 59, 13, 214, 530 + 96 * Number(side > 0), 256, 80);
    const cx = side * 145,
      cz = 5773;
    tray(cx, cz, 91, 91, 0x32404f);
    part(new THREE.CylinderGeometry(32, 36, 7, 24).translate(cx, 7, cz), 0x151f29);
    part(
      new THREE.TorusGeometry(28, 2, 6, 24).rotateX(Math.PI / 2).translate(cx, 11, cz),
      0x627284,
      0.4,
      0.47,
    );
    part(
      new THREE.SphereGeometry(26, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
        .scale(1, 0.74, 1)
        .translate(cx, 10, cz),
      0x6a7784,
      0.31,
      0.21,
    );
  }
  install(deck, 'rigid');
}
