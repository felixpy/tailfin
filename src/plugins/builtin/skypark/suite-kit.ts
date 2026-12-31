import { BoxGeometry, BufferAttribute, type BufferGeometry, Vector3 } from 'three/webgpu';
import { Joinery as DeckJoinery, type Pt, type Stock, type Tile } from '@/plugins/sdk/deck/joinery';

export * from '@/plugins/sdk/deck/joinery';

function veneer(member: BoxGeometry) {
  member.computeBoundingBox();
  const bounds = member.boundingBox!;
  const spans = bounds.getSize(new Vector3()).toArray();
  const centre = bounds.getCenter(new Vector3());
  const p = member.getAttribute('position'),
    uv = member.getAttribute('uv');
  const slice = Math.sin(centre.dot(new Vector3(7.9, 11.3, 9.1)));
  const tone = new Float32Array(p.count);
  const index = member.getIndex()!;
  for (const [i, group] of member.groups.entries()) {
    const axis = i >> 1;
    let length = (axis + 1) % 3,
      width = (axis + 2) % 3;
    if (spans[width]! > spans[length]!) [length, width] = [width, length];
    for (let j = group.start; j < group.start + group.count; j++) {
      const v = index.getX(j);
      if (tone[v]) continue;
      const along = p.getComponent(v, length);
      const across = p.getComponent(v, width);
      uv.setXY(v, along / 1.46 + slice * 0.728, across / 0.17 + slice * 1.817);
      tone[v] = 1 + 0.041 * slice;
    }
  }
  member.setAttribute('thread', new BufferAttribute(tone, 1));
}

export class Joinery extends DeckJoinery {
  override add(stock: Stock, g: BufferGeometry, tile?: Tile) {
    if (stock[3] === 1 && !tile && g instanceof BoxGeometry && g.index && !g.hasAttribute('thread'))
      veneer(g);
    super.add(stock, g, tile);
  }
}

export function located(room: Joinery, position: Pt, yaw = 0, pitch = 0) {
  return new (class extends Joinery {
    override add(stock: Stock, g: BufferGeometry, tile?: Tile) {
      if (
        stock[3] === 1 &&
        !tile &&
        g instanceof BoxGeometry &&
        g.index &&
        !g.hasAttribute('thread')
      )
        veneer(g);
      if (pitch) g.rotateX(pitch);
      if (yaw) g.rotateY(yaw);
      room.add(stock, g.translate(...position), tile);
    }
  })();
}

export const marble: Stock = [0xeae1cf, 0.343, 0.019, 4, -1];

export function fine(stock: Stock): Stock {
  return [stock[0], stock[1], stock[2], stock[3] ?? 0, stock[4] === -1 ? -6 : -5];
}
