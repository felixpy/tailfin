import * as T from 'three/webgpu';
import { Joinery } from '@/plugins/sdk/deck/joinery';
import { promenade } from './promenade-layout';
export * from '@/plugins/sdk/deck/joinery';

export class Kit extends Joinery {
  constructor(soffit = 0, flat = false) {
    super(soffit, flat, promenade.inside, promenade.floor);
  }
}

export function lathed(profile: readonly [number, number][], steps: number) {
  const path = profile.map(([r, y]) => new T.Vector2(r, y));
  const shape = new T.LatheGeometry(path, steps);
  if (path[0]!.x === 0 || path.at(-1)!.x === 0) {
    const ring = shape.getAttribute('position');
    const axial = (i: number) => Number(ring.getX(i) === 0 && ring.getZ(i) === 0);
    const raw = shape.index!.array;
    const faces: number[] = [];
    for (let i = 0; i < raw.length; i += 3) {
      const a = raw[i]!,
        d = raw[i + 1]!,
        c = raw[i + 2]!;
      if (axial(a) + axial(d) + axial(c) < 2) faces.push(a, d, c);
    }
    shape.setIndex(faces);
  }
  return shape;
}
