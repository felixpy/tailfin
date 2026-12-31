import { Color } from 'three/webgpu';
import { chalk, limestone, titanium } from './ship-crescent';
import { iron, ivory, pt, steel, type Yard } from './ship-fabrication';
import { type District, arc, at, basalt, box, frost, zinc } from './ship-district-kit';
import { pavilion } from './ship-district-pavilion';
import { promenade } from './ship-district-promenade';
import { observationZ } from './ship-district-rooms';
export { observationZ };

function observationDeck(y: District, glass: Yard) {
  arc(y.oxide, basalt, 0, 5962, -1460, 874, 124, 248, 44);
  arc(y.blanket, ivory, 0, 5914, -1523, 836, 43, 190, 16);
  arc(y.windows.blanket, 0x54697a, 0, 5963, -1585, 764, 62, 38);
  arc(y.alloy, iron, 0, 6007, -1550, 772, 41, 133);
  for (const side of [-1, 1]) {
    const u = side * 323;
    arc(y.windows.blanket, 0x6b8199, side * 167, 6017.9, -1618.5, 246, 13.3, 8, 1.9);
    for (const radius of [6009.48, 6025.69]) {
      arc(y.blanket, ivory, side * 168, radius, -1619.6, 248, 3.7, 17, 1.2);
    }
    for (const d of [108, 222]) {
      box(y.alloy, steel, side * d, 6017.9, -1622, 3.9, 17, 8);
    }
    box(y.alloy, zinc, side * 327, 5980, -1531, 101, 139, 202);
    arc(y.oxide, basalt, u, 5968, -1633, 97, 107, 14, 14);
    arc(y.windows.blanket, 0x68808d, u, 5967, -1640, 78, 73, 8, 9);
    for (const t of [-1, 1]) {
      arc(y.blanket, frost, u, 5967 + t * 44, -1640, 91, 21, 21, 7);
      box(y.alloy, steel, u + 34 * t, 5967, -1646.8, 6, 78, 11);
    }
    arc(y.alloy, steel, u, 5961, -1644, 86, 4.3, 14, 1.4);
    arc(y.enamel, ivory, u + side * 13, 5990, -1645, 61, 11, 9, 4);
    y.alloy.bar(steel, pt(5864, side * 325, -1435), pt(5952, side * 327, -1614), 22);
    y.alloy.bar(iron, pt(6065, side * 264, -1402), pt(6007, side * 318, -1581), 22);
    y.alloy.bar(steel, pt(5916, side * 182, -1588), pt(5941, side * 56, -1685), 10);
  }
  pavilion(y, glass);
  promenade(y, glass);
}

function shoulder(y: District) {
  const sections = [
    [-737, 1225, 95, 0.38],
    [-920, 1150, 109, 0.79],
    [-977, 980, 111, 0.99],
    [-1081, 710, 106, 1],
    [-1170, 559, 98, 1],
    [-1266, 474, 89, 0.98],
    [-1352, 437, 82, 0.98],
    [-1377, 431, 81, 0.82],
    [-1506, 403, 72, 0.61],
    [-1563, 365, 59, 0.36],
  ] as const;
  const count = 32;
  const profile = (x: number) => Math.sign(x) * Math.abs(x) ** 0.62;
  const rings = sections.map(([z, w, h]) =>
    Array.from({ length: count }, (_, i) => {
      const theta = (i * Math.PI * 2) / count;
      return at(w * profile(Math.sin(theta)), 5962 + h * profile(Math.cos(theta)), z);
    }),
  );
  const normals = rings.map((loop, k) =>
    loop.map((_, i) => {
      const tangent = loop[(i + 1) % count]!.clone().sub(loop[(i + count - 1) % count]!);
      return tangent
        .cross(
          rings[Math.max(0, k - 1)]![i]!.clone().sub(rings[Math.min(rings.length - 1, k + 1)]![i]!),
        )
        .normalize();
    }),
  );
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const porcelain = i % 16 < 5 || i % 16 >= 11;
    for (let k = 1; k < rings.length; k++) {
      const trim = k === 7;
      const skin = trim ? y.alloy : porcelain ? y.enamel : y.oxide;
      const tone = trim ? titanium : porcelain ? (i < 5 || i >= 27 ? chalk : limestone) : basalt;
      const edge = (l: number, m: number) => {
        const [z, , , ao] = sections[l]!;
        return skin.vertex(
          rings[l]![m % count]!,
          normals[l]![m % count]!,
          new Color(tone).multiplyScalar(ao),
          m / 4,
          -z / 410,
        );
      };
      skin.quad(edge(k - 1, i), edge(k, i), edge(k, j), edge(k - 1, j));
    }
  }
}

export function harbor(y: District, glass: Yard) {
  shoulder(y);
  observationDeck(y, glass);
}
