import { type DataTexture, DoubleSide, MathUtils, MeshStandardNodeMaterial } from 'three/webgpu';
import { fwidth, positionLocal, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { proceduralBumpNormal } from '@/plugins/sdk/surface';
import type { Point, ShipContext } from './spec';
import { type Drum, brass } from './sky-gate-summit-ring';
import {
  bankCentre,
  bankHalf,
  bankRadius,
  framePitch,
  galleryStarts,
  lowerWalk,
  shadeFrame,
  shadeHalf,
  tangent,
  upperWalk,
} from './sky-gate-summit-loggia';
import { type Works, slate, porcelain } from './sky-gate-works';

export function pierBays(drum: Drum) {
  return drum.run.flatMap((_, i) => (i % 4 === 0 && i % 14 !== 0 ? [i] : []));
}

export interface Frontage {
  roof?: 'lower' | 'upper' | 'gallery';
  leg?: readonly [heel: number, head: number];
}

const pitch = 256;

export function apron(
  w: Works,
  drum: Drum,
  h: number,
  edge: number,
  inside: number,
  { roof, leg }: Frontage,
) {
  const loggias = roof === 'lower' ? lowerWalk : roof === 'upper' ? upperWalk : [];
  const piers = leg ? pierBays(drum) : [];
  const run = drum.run;
  for (let i = 0; i < run.length - 1; i++) {
    const a = run[i]!,
      b = run[i + 1]!;
    const pair = [a, b];
    const neighbour = (indices: number[]) => indices.find((j) => j === i || j === i + 1);
    const grove = neighbour(loggias);
    const foot = neighbour(piers);
    const hall =
      roof === 'gallery'
        ? galleryStarts.find((start) => i >= start - 1 && i <= start + 5)
        : undefined;
    let zone = 0;
    let frame: ReturnType<typeof tangent> | undefined;
    if (foot != null && leg) {
      const at = drum.jamb(foot, (leg[0] + leg[1]) / 2);
      frame = tangent(at(h, leg[0], 0, 0), at(h, leg[0], 1, 0));
      zone = 2;
    } else if (grove != null) {
      frame = shadeFrame(drum, h, edge, grove);
      zone = 1;
    } else if (hall != null) zone = 3;

    const at = (u: number, r: number): Point => drum.at(u, h, r);
    const map = (u: number, r: number): [number, number] => {
      const [s, d] = frame
        ? frame.project(at(u, r))
        : hall != null
          ? [
              Math.min(i + (u === a ? 0 : 1) - hall, hall + 5 - i - (u === a ? 0 : 1)) * 25,
              r - inside - 29,
            ]
          : [r - inside, edge - r];
      return [s * 1248, (d + zone * pitch) * 912];
    };
    const course = (finish: 'summitDeck' | 'alloy', tint: number, r: number, end: number) =>
      w.skin(finish, tint, pair, [r, end], at, finish === 'summitDeck' ? map : undefined);
    course('summitDeck', porcelain, edge, edge - 1.76);
    course('summitDeck', 0xa3a19c, edge - 1.76, edge - 2.86);
    course('summitDeck', porcelain, edge - 2.86, edge - 3.4);
    course('alloy', brass, edge - 3.4, edge - 3.53);
    course('summitDeck', 0xd6c8b4, edge - 3.53, edge - 9.97);
    course('alloy', slate, edge - 9.97, edge - 10.2);
    course('summitDeck', 0xd3c6b2, edge - 10.2, inside);
  }
}

export function summitDeck(ctx: ShipContext, sheet: DataTexture) {
  const deck = ctx.bag.track(
    new MeshStandardNodeMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.6,
      metalness: 0.033,
      name: 'Sky Gate · observation promenade',
    }),
  );
  const day = uniform(1).onRenderUpdate(() =>
    MathUtils.smoothstep(ctx.lighting.sunElevation, -6, 22),
  );
  const zone = uv().y.div(pitch).round();
  const station = uv().x;
  const u = station.abs(),
    d = uv().y.sub(zone.mul(pitch));
  const loggia = zone.equal(1),
    pier = zone.equal(2),
    hall = zone.equal(3);

  const bed = vec2(u.sub(bankHalf), d.sub(bankCentre).abs().sub(bankRadius));
  const grove = bed
    .max(0)
    .length()
    .max(
      bed.x
        .add(bed.y)
        .add(0.6 * bankRadius)
        .mul(Math.SQRT1_2),
    );
  const seat = vec2(
    u.sub(u.div(framePitch).round().mul(framePitch)).abs().sub(4.6),
    d.add(3.56).abs().sub(0.36),
  )
    .max(0)
    .length()
    .max(u.sub(17.4));
  const foot = vec2(u.div(framePitch).fract().sub(0.5).abs().mul(framePitch), d.add(1.45))
    .abs()
    .sub(0.32)
    .max(0)
    .length()
    .max(u.sub(19.53));
  const glass = d.add(0.38).abs().sub(0.24).max(u.sub(19.35));
  const canopy = vec2(u.sub(shadeHalf), d.add(4.5).abs().sub(5.28)).max(0).length();
  const bracket = vec2(u.sub(9.8 * 1.34), d.abs().sub(6.45 * 1.34))
    .max(0)
    .length();
  const entrance = d.max(d.add(20).negate()).max(station.negate());
  const distance = loggia.select(
    grove.min(seat).min(foot).min(glass),
    pier.select(bracket, hall.select(entrance, 6)),
  );
  const occlusion = distance
    .smoothstep(0.023, 0.65)
    .mul(0.56)
    .add(0.44)
    .mul(distance.smoothstep(-0.22, 3.4).mul(0.33).add(0.67));
  const shade = loggia.select(canopy.smoothstep(-0.25, 3.6).mul(0.45).add(0.55), 1);
  const downlight = d
    .add(8.76)
    .abs()
    .smoothstep(0, 4.93)
    .oneMinus()
    .pow2()
    .add(d.sub(0.25).abs().smoothstep(0, 5.84).oneMinus().pow2())
    .mul(u.smoothstep(shadeHalf - 1, shadeHalf + 2).oneMinus());
  const front = d.max(station.negate()).max(d.negate()).smoothstep(-0.7, 7.73).oneMinus().pow2();
  const spill = loggia.select(downlight, hall.select(front, 0)).mul(day.mul(-0.78).add(1));

  const p = positionLocal.xz;
  const tile = p.div(vec2(1.8, 0.9));
  const pixel = fwidth(tile).max(vec2(0.0001));
  const edge = tile.sub(tile.round()).abs().sub(vec2(0.003, 0.006)).div(pixel).add(0.5).clamp();
  const joint = edge.x
    .min(edge.y)
    .oneMinus()
    .mul(pixel.length().smoothstep(0.048, 0.55).oneMinus());
  const grit = texture(sheet, p.mul(0.0321));
  const honed = grit.r.mul(0.36).add(grit.g.mul(0.14)).add(0.782).mul(joint.mul(-0.31).add(1));
  deck.colorNode = vec3(honed.mul(occlusion).mul(shade));
  deck.aoNode = occlusion;
  deck.roughnessNode = grit.g.mul(0.26).add(joint.mul(0.17)).add(0.43);
  deck.normalNode = proceduralBumpNormal(grit.r.mul(0.6).sub(joint), 0.006);
  deck.emissiveNode = vec3(0.18, 0.105, 0.043).mul(spill).mul(occlusion).mul(honed);
  return deck;
}
