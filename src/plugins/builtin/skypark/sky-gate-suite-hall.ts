import type { Node, TextureNode } from 'three/webgpu';
import { float, mix, positionLocal, texture, vec2, vec3 } from 'three/tsl';
import { bayWidth } from './sky-gate-cabins';
import { galleryFittings } from './sky-gate-suite-fittings';
import type { ShipContext } from './spec';

type Scalar = Node<'float'>;
type Pair = Node<'vec2'>;
type RGB = Node<'vec3'>;

type Hall = {
  cells: Pair;
  pane: Pair;
  slope: Pair;
  sky: RGB;
  height: Scalar;
  depth: Scalar;
  sun: RGB;
};

const width = bayWidth * 3;
const rear = 8.9;

export function publicGallery(ctx: ShipContext, cabin: Hall, chairs: TextureNode, pixel: Scalar) {
  const motifs = texture(galleryFittings(ctx));
  return () => {
    const { pane, cells, slope, sky, height, sun } = cabin;
    const day = sky.g.smoothstep(0.077, 0.41);
    const zone = cells.x.div(3);
    const deck = positionLocal.y.sub(pane.y.mul(height)).div(8.7).round();
    const hash = zone.floor().mul(0.381966).add(deck.mul(0.7234)).add(0.2641).fract();
    const seed = hash.mul(hash.add(23.19)).fract();
    const sign = seed.lessThan(0.504).select(1, -1);
    const room = vec2(width, height);
    const entrance = vec2(zone.fract(), pane.y);
    const rate = slope.mul(vec2(bayWidth, height)).div(5.8);
    const reach = entrance.sub(0.5).mul(rate.sign()).negate().add(0.5).mul(room);
    const clip = reach.div(rate.abs().max(0.0001));
    const end = clip.x.min(clip.y).min(rear);
    const origin = room.mul(entrance).sub(vec2(width * 0.5, 0));
    const ray = rate.mul(vec2(sign, 1));
    const start = origin.mul(vec2(sign, 1));
    const at = (depth: number | Scalar) => start.add(ray.mul(depth));
    const p = at(end);
    const x = p.x.abs();
    const side = float(width * 0.5).sub(x);
    const back = float(rear).sub(end);
    const head = height.sub(p.y);
    const edge = side.min(back).min(end);
    const visible = (distance: Scalar) => distance.div(pixel).smoothstep(-0.63, 0.63);
    const fine = pixel.smoothstep(0.023, 0.125).oneMinus();
    const line = (distance: Scalar, w: number) => visible(distance.abs().negate().add(w));
    const amber = vec3(1, 0.661, 0.342);
    const bank = seed.mul(5.193).fract();
    const lit = day.mul(-0.21).add(1).mul(bank.mul(0.549).add(0.606));
    const lamp = amber.mul(lit);
    const bounce = sky.mul(0.972).add(lamp.mul(0.418));
    const glory = (v: Scalar, r: number) => v.mul(r).pow2().add(1).reciprocal();
    const tint = (rgb: RGB) => {
      const hot = rgb.g.smoothstep(0.772, 0.964).mul(rgb.r.smoothstep(0.802, 0.968));
      return rgb.pow2().mul(bounce).add(lamp.mul(hot).mul(0.961));
    };
    const level = pixel.mul(57).max(1).log2().min(4.58);
    const sample = (offset: Pair, size: Pair, t: Pair) => {
      const xy = t.clamp(vec2(0.005), vec2(0.995)).mul(size).add(offset).div(1024);
      return motifs.sample(xy).level(level);
    };
    const mural = hash.lessThan(0.34);
    const library = hash.greaterThan(0.668);
    const half = x.max(pixel.mul(0.68).add(0.013)).negate();
    const panel = mural.select(p.x, half).div(width).add(0.5);
    const wall = sample(
      vec2(library.or(mural).select(0, 512), mural.select(0, 320)),
      vec2(1024, 320),
      vec2(panel, head.div(height)),
    );
    const accent = glory(x.sub(4.762), 0.728).mul(glory(p.y.sub(2.68), 0.427));
    const lining = tint(wall.rgb)
      .mul(vec3(1.09, 0.988, 1.036))
      .mul(accent.mul(1.335).add(1));
    const seam = end.mul(6.48).fract().sub(0.5).abs();
    const grain = pixel.smoothstep(0.012, 0.07).oneMinus();
    const reed = seam.smoothstep(0.329, 0.474).sub(0.196).mul(grain).mul(-0.498).add(0.907);
    const wood = vec3(0.369, 0.193, 0.121).mul(reed).mul(bounce);
    const fixtures = end.sub(4.28).abs().sub(1.895);
    const shaft = vec2(fixtures.mul(1.48), p.y.sub(2.79).mul(0.383));
    const sconce = shaft.dot(shaft).add(0.56).reciprocal().mul(0.341);
    const opal = line(fixtures, 0.081).mul(line(p.y.sub(2.79), 0.894));
    const returns = wood.add(lamp.mul(opal.mul(2).add(sconce)));
    const cove = glory(head.sub(0.255), 3.81)
      .mul(0.154)
      .add(line(head.sub(0.247), 0.026));
    const walls = mix(lining, returns, visible(back.sub(side))).add(lamp.mul(cove));
    const corner = side.max(back).min(p.y).smoothstep(0, 0.724).mul(0.51).add(0.49);
    const border = edge.sub(0.466);
    const slat = p.x.mul(6.26).fract().sub(0.5).abs().smoothstep(0.316, 0.461);
    const slats = slat.sub(0.223).mul(grain).mul(-0.541).add(0.889);
    const rib = vec3(0.256, 0.162, 0.099).mul(slats).mul(bounce);
    const spots = vec2(p.x.mul(0.447).fract().sub(0.5), end.mul(0.34).fract().sub(0.5));
    const pool = glory(spots.length(), 7.861);
    const well = glory(border, 4.35).mul(0.366);
    const ceiling = rib
      .add(lamp.mul(well.add(line(border, 0.047).mul(1.5))))
      .add(lamp.mul(pool.mul(0.149).add(line(spots.length().mul(2.67), 0.052).mul(2.19))));
    const track = 0.339;
    const outer = vec2(seed, hash).mul(4.173).fract().mul(3.17).add(0.873);
    const inner = vec2(seed, hash).mul(7.345).fract().mul(2.196).sub(0.487);
    const drape = (u: Scalar) => {
      const left = u.lessThan(0);
      const tuck = left.select(outer.x, outer.y);
      const gather = left.select(inner.x, inner.y);
      const stile = u
        .abs()
        .sub(bayWidth * 0.5)
        .abs();
      return u
        .abs()
        .sub(width * 0.5)
        .add(tuck)
        .max(gather.sub(stile));
    };
    const blade = p.x.add(sun.x.mul(sign).mul(end.sub(track)).div(sun.z.max(0.2)));
    const onFloor = height.sub(1.2).sub(sun.y.div(sun.z.max(0.2)).mul(end.add(2.46)));
    const patch = onFloor.min(drape(blade).negate()).smoothstep(-0.228, 0.4);
    const beam = patch.mul(sun.z.smoothstep(0.16, 0.46)).mul(sun.y.smoothstep(0.03, 0.27));
    const host = seed.mul(8.26).fract().greaterThan(0.426);
    const islandAt = 5.6;
    const spacing = hash.mul(1.41).add(5.812);
    const seatsAt = host.select(2.91, 4.36).add(bank.mul(1.207));
    const offset = (u: Scalar) => u.abs().sub(spacing);
    const central = (u: Scalar) => u.abs().lessThan(spacing.mul(0.5)).and(host.not());
    const party = central(x).select(x, offset(x));
    const basin = vec2(party, end.sub(seatsAt)).length();
    const rug = visible(basin.sub(2.21));
    const marks = line(basin.sub(2.062), 0.031);
    const reflection = glory(p.x, 0.396).mul(glory(end.sub(3.1), 0.458));
    const counter = vec2(x.sub(library.select(2.562, 3.31)).max(0), end.sub(islandAt + 0.06))
      .length()
      .sub(0.112);
    const base = host
      .select(counter.smoothstep(-0.031, 0.562), 1)
      .mul(basin.smoothstep(0.45, 1.945))
      .mul(0.79)
      .add(0.21);
    const seams = vec2(p.x, end).mul(0.767).fract().sub(0.5).abs();
    const seamShade = seams.x.max(seams.y).smoothstep(0.489, 0.5).mul(fine).mul(0.119).oneMinus();
    const contact = base.mul(
      vec2(party.abs().sub(1.293).abs(), end.sub(seatsAt))
        .length()
        .smoothstep(0.052, 0.684)
        .mul(0.58)
        .add(0.42),
    );
    const stone = mix(vec3(0.188, 0.224, 0.223), vec3(0.385, 0.273, 0.192).mul(seamShade), rug).add(
      amber.mul(marks).mul(0.252),
    );
    const reflectedLamp = glory(x.sub(library.select(1.94, 2.812)), 2.3).mul(
      glory(end.sub(3.6), 0.684),
    );
    const standAt = hash.mul(0.697).add(1.859);
    const standX = spacing.add(2.824);
    const lampDistance = vec2(x.sub(standX), end.sub(standAt)).length();
    const footprint = lampDistance.smoothstep(0.239, 0.672).mul(0.69).add(0.31);
    const polish = glory(lampDistance, 1.157).mul(0.385);
    const floor = stone
      .mul(
        bounce
          .add(lamp.mul(reflection.mul(0.349).add(polish)))
          .add(lamp.mul(host.select(reflectedLamp.mul(0.373), 0)))
          .add(vec3(1, 0.874, 0.711).mul(beam)),
      )
      .mul(contact)
      .mul(footprint);
    const deckLight = mix(floor, ceiling, p.y.greaterThan(0.01).select(1, 0)).mul(
      edge.smoothstep(0, 0.426).mul(0.55).add(0.45),
    );
    let roomColor = p.y.min(head).lessThan(0.001).select(deckLight, walls.mul(corner));
    const twin = seed.mul(3.546).fract().lessThan(0.386);
    const hungAt = twin.or(host.not()).select(seatsAt, islandAt);
    const hanging = at(hungAt);
    const drop = height.sub(hanging.y).div(twin.select(3.612, 4.515));
    const lampSet = seed.mul(6.36).fract().lessThan(0.409);
    const clusterX = twin.select(offset(hanging.x).div(7.592), hanging.x.div(10.57)).add(0.5);
    const centreBand = clusterX.sub(0.5).abs().lessThan(0.323);
    const lamps = sample(vec2(lampSet.select(0, 512), 640), vec2(512, 208), vec2(clusterX, drop));
    const hung = drop
      .lessThan(1)
      .and(end.greaterThan(hungAt))
      .and(bank.greaterThan(0.276))
      .and(centreBand)
      .select(lamps.a, 0);
    const chandelier = tint(lamps.rgb).mul(1.12);
    const desk = at(islandAt);
    const island = sample(
      vec2(library.select(512, 0), 848),
      vec2(512, 176),
      vec2(desk.x.div(10.6).add(0.5), desk.y.abs().div(-3.65).add(1)),
    );
    const surface = desk.y
      .lessThan(0)
      .and(head.greaterThan(0.1))
      .select(glory(desk.y, 1.839).mul(0.416), 0);
    const bar = desk.y
      .abs()
      .lessThan(3.65)
      .and(host)
      .and(desk.x.abs().lessThan(4.86))
      .select(island.a.mul(end.greaterThan(islandAt).select(1, surface)), 0);
    roomColor = mix(mix(roomColor, tint(island.rgb), bar), chandelier, hung);
    const seat = at(seatsAt);
    const middle = central(seat.x);
    const centre = middle.select(seat.x, offset(seat.x));
    const deskSet = library.or(bank.lessThan(0.24)).select(1, 3);
    const sideSet = seat.x.lessThan(0).select(deskSet, seed.lessThan(0.5).select(5, 0));
    const plan = middle.select(library.select(0, 5), sideSet);
    const chair = vec2(centre.div(4.582).add(0.5), seat.y.div(3.849));
    const tile = chair.clamp(vec2(0.006), vec2(0.994));
    const bound = chair.min(chair.oneMinus());
    const a = bound.x.min(bound.y).min(end.sub(seatsAt));
    const pic = chairs
      .sample(vec2(tile.x.add(plan).div(6), tile.y.div(-3).add(1)))
      .level(level.add(0.485));
    roomColor = mix(roomColor, tint(pic.rgb).mul(1.964), pic.a.mul(visible(a.mul(3.8))));
    const tall = at(standAt);
    const itemX = tall.x.abs().sub(standX);
    const tree = tall.x.lessThan(0).and(seed.greaterThan(0.218)).or(bank.lessThan(0.168));
    const itemHeight = tree.select(2.997, 2.147);
    const itemParams = vec2(itemX.div(1.128).add(0.5), tall.y.abs().div(itemHeight).oneMinus());
    const accentTex = sample(vec2(tree.select(515, 3), 646), vec2(82, 201), itemParams);
    const basinLight = tree.select(vec3(0.843, 0.932, 0.833), vec3(0.919, 0.74, 0.491));
    const reflect = tall.y.lessThan(0).select(0.186, 1);
    const present = itemParams.x
      .sub(0.5)
      .abs()
      .lessThan(0.493)
      .and(itemParams.y.greaterThan(0))
      .and(tall.y.greaterThan(-0.462))
      .and(end.greaterThan(standAt).or(tall.y.lessThan(0)));
    const stand = present.select(reflect.mul(accentTex.a), 0);
    roomColor = mix(roomColor, tint(accentTex.rgb).mul(basinLight), stand);
    const cloth = at(track);
    const lift = cloth.y.div(height).clamp().mul(3.142).sin();
    const dimity = drape(cloth.x).sub(lift.mul(0.187));
    const show = glory(dimity, 0.424);
    const gathered = dimity.mul(25.292).add(dimity.mul(4.13).sin().mul(1.714)).sub(lift.mul(0.827));
    const thread = gathered.cos().mul(0.179).sub(gathered.mul(2).sin().mul(0.067));
    const endShade = cloth.y.min(height.sub(cloth.y)).smoothstep(0.01, 1.197).mul(0.38).add(0.62);
    const folded = thread.mul(fine).add(0.816).mul(endShade);
    const linen = mix(vec3(0.843, 0.818, 0.78), vec3(0.339, 0.383, 0.37), bank);
    const silk = linen
      .mul(sky.mul(0.916).add(lamp.mul(0.263)))
      .mul(folded)
      .mul(show.mul(0.51).add(0.64));
    const sheer = visible(dimity.add(0.659)).mul(0.294).add(visible(dimity).mul(0.706));
    const light = mix(roomColor, silk, sheer);
    return light.mul(float(0.793).div(cabin.depth.mul(0.53).add(0.39)));
  };
}
