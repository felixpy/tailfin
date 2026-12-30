import { Float32BufferAttribute, PlaneGeometry } from 'three/webgpu';
import { tint, type Joinery, type Stock } from './joinery';

const emerald: Stock = [0x527742, 0.396, 0.019];

export function rosette(k: Joinery) {
  const count = 8,
    rows = 14,
    width = 8;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399 + 0.57;
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    const spread = 0.103 + 0.044 * Math.sin(angle * 3.4);
    const height = 0.078 + (0.137 * i) / count;
    const plane = new PlaneGeometry(1, 1, width, rows);
    const pos = plane.getAttribute('position');
    const weight = new Float32Array(pos.count);
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      const reach = 0.024 + spread * t ** 1.38;
      const arch = Math.sin(Math.PI * t);
      const crest = 1.132 + height * (t + 0.41 * arch) - 0.047 * t * t;
      const blade = (0.025 + 0.008 * Math.cos(angle)) * arch ** 0.74 + 0.00053;
      for (let col = 0; col <= width; col++) {
        const u = (col * 2) / width - 1;
        const rib = u === 0;
        const turn = Math.cos(t * 3 + angle) * t * 0.032;
        const lateral = blade * u + turn;
        const roll =
          blade * (0.36 * Math.abs(u) - 0.529 * u * u + 0.19 * u * Math.sin(angle + t * 4));
        const index = row * (width + 1) + col;
        pos.setXYZ(
          index,
          2.016 + dx * reach + dz * lateral,
          crest + roll + (rib ? 0.001 : 0),
          12.332 + dz * reach - dx * lateral,
        );
        weight[index] = (0.42 + 0.55 * t + 0.11 * arch) * (rib ? 1.59 : 1 - 0.19 * u * u);
      }
    }
    plane.setAttribute('thread', new Float32BufferAttribute(weight, 1));
    plane.computeVertexNormals();
    const underside = plane.clone();
    const order = underside.getIndex()!;
    for (let j = 0; j < order.count; j += 3) {
      const v = order.getX(j);
      order.setX(j, order.getX(j + 1));
      order.setX(j + 1, v);
    }
    underside.computeVertexNormals();
    k.add(tint(emerald, 0.89 + 0.16 * Math.sin(angle * 3)), plane);
    k.add(tint(emerald, 0.712), underside);
  }
}
